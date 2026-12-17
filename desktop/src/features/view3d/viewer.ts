import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Group,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Point } from '@/domain/model/primitives';
import type { Point3, ViewMode } from '@/domain/model/views';
import { labelPoint } from '@/domain/rooms/polygon';
import { bestHeading, blockers, firstFree, type Blocker } from '@/domain/scene3d/collision';
import type { Bounds3D, Scene3D } from '@/domain/scene3d/scene';
import {
  EYE_MM,
  look,
  lookAngles,
  walkStep,
  walkTarget,
  type WalkInput,
  type WalkState,
} from '@/domain/scene3d/walk';
import { BACKDROPS, type Backdrop } from './theme';
import {
  applyBackdrop,
  buildGroup,
  createMaterials,
  disposeGroup,
  framingFor,
  worldBox,
  type SceneMaterials,
} from './threeScene';

const ORBIT_FOV = 45;
const WALK_FOV = 65;

/** Câmera em mm do documento (o formato das vistas salvas). */
export interface CameraView {
  mode: ViewMode;
  position: Point3;
  target: Point3;
}

/** Avisos do visualizador para a interface. */
export interface ViewerEvents {
  /** Mudou o modo, ou o mouse foi preso/solto na caminhada. */
  onModeChange?: (mode: ViewMode, mouseLocked: boolean) => void;
}

/** O sistema oferece WebGL? (A vista 3D mostra um aviso em vez de quebrar.) */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

const toWorld = (p: Point3) => new Vector3(p.x / 1000, p.z / 1000, p.y / 1000);
/** Sem arredondar: a vista salva precisa voltar exatamente à mesma imagem. */
const fromWorld = (v: Vector3): Point3 => ({ x: v.x * 1000, y: v.z * 1000, z: v.y * 1000 });

const MOVE_KEYS: Record<string, [forward: number, strafe: number]> = {
  KeyW: [1, 0],
  ArrowUp: [1, 0],
  KeyS: [-1, 0],
  ArrowDown: [-1, 0],
  KeyA: [0, -1],
  ArrowLeft: [0, -1],
  KeyD: [0, 1],
  ArrowRight: [0, 1],
};

/**
 * Renderizador, câmera, luzes e controles de uma vista 3D aberta (docs/3d.md). Na órbita desenha
 * só quando algo muda; na caminhada roda um laço por quadro, que só redesenha se houve movimento.
 */
export class Viewer3D {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(ORBIT_FOV, 1, 0.05, 500);
  private readonly controls: OrbitControls;
  private readonly materials: SceneMaterials = createMaterials();
  private readonly observer: ResizeObserver;
  private group: Group | null = null;
  private bounds: Bounds3D | null = null;
  private framed = false;
  private backdrop: Backdrop = 'dark';
  private blockers: Blocker[] = [];
  private roomPoints: Point[] = [];

  // Caminhada
  private walk: WalkState | null = null;
  private readonly keys = new Set<string>();
  private dragging = false;
  private frameId = 0;
  private lastTime = 0;
  private orbitBefore: { position: Vector3; target: Vector3 } | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly events: ViewerEvents = {},
  ) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Vista 3D');
    host.appendChild(this.canvas);

    this.scene.background = new Color(BACKDROPS.dark.background);
    this.scene.add(new HemisphereLight('#ffffff', '#5a5650', 1.6));
    this.scene.add(new AmbientLight('#ffffff', 0.35));
    const sun = new DirectionalLight('#ffffff', 1.4);
    sun.position.set(6, 12, 9);
    this.scene.add(sun);

    this.camera.position.set(8, 8, 10);
    this.controls = new OrbitControls(this.camera, this.canvas);
    // Não descer abaixo do chão.
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 0.5;
    this.controls.maxDistance = 300;
    this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', this.render);

    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(host);
    this.resize();
  }

  get mode(): ViewMode {
    return this.walk ? 'walk' : 'orbit';
  }

  /** Troca a cena. A primeira cena com conteúdo é enquadrada; depois a câmera fica onde está. */
  setScene(scene: Scene3D): void {
    if (this.group) {
      this.scene.remove(this.group);
      disposeGroup(this.group);
    }
    this.group = buildGroup(scene, this.materials);
    applyBackdrop(this.group, this.materials, this.backdrop);
    this.scene.add(this.group);
    this.showCeilings(this.walk !== null);
    this.bounds = scene.bounds;
    this.blockers = blockers(scene);
    this.roomPoints = scene.floors.map((f) => labelPoint(f.polygon));
    if (!this.framed && this.bounds) {
      this.frame();
      this.framed = true;
    }
    this.render();
  }

  /** Troca o fundo (cor da cena, chão e grade). Vale também para `renderImage`. */
  setBackdrop(backdrop: Backdrop): void {
    if (backdrop === this.backdrop) return;
    this.backdrop = backdrop;
    this.scene.background = new Color(BACKDROPS[backdrop].background);
    applyBackdrop(this.group, this.materials, backdrop);
    this.render();
  }

  /** Enquadra tudo, olhando de cima e de frente (sai da caminhada). */
  frame(): void {
    if (!this.bounds) return;
    if (this.walk) this.exitWalk(false);
    const { position, target } = framingFor(worldBox(this.bounds), ORBIT_FOV, this.camera.aspect);
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.controls.update();
    this.render();
  }

  /** Câmera atual, em mm, para salvar como vista. */
  currentView(): CameraView {
    if (this.walk) {
      return {
        mode: 'walk',
        position: { x: this.walk.x, y: this.walk.y, z: EYE_MM },
        target: walkTarget(this.walk),
      };
    }
    return {
      mode: 'orbit',
      position: fromWorld(this.camera.position),
      target: fromWorld(this.controls.target),
    };
  }

  /** Vai para uma vista salva (entra ou sai da caminhada conforme o modo dela). */
  applyView(view: CameraView): void {
    if (view.mode === 'walk') {
      const { yaw, pitch } = lookAngles(view.position, view.target);
      const state = { x: view.position.x, y: view.position.y, yaw, pitch };
      if (this.walk) {
        this.walk = state;
        this.placeWalkCamera();
      } else this.enterWalk(state);
      return;
    }
    if (this.walk) this.exitWalk(false);
    this.camera.position.copy(toWorld(view.position));
    this.controls.target.copy(toWorld(view.target));
    this.controls.update();
    this.render();
  }

  /**
   * Começa a caminhar: num estado dado ou no primeiro ponto livre entre o centro da órbita e o
   * meio de cada ambiente, virado para onde há mais espaço livre.
   */
  enterWalk(state?: WalkState): void {
    if (this.walk) return;
    let start = state;
    if (!start) {
      const target = fromWorld(this.controls.target);
      const spot = firstFree([target, ...this.roomPoints], this.blockers) ?? target;
      start = { x: spot.x, y: spot.y, yaw: bestHeading(spot, this.blockers), pitch: 0 };
    }
    this.orbitBefore = {
      position: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
    this.walk = start;
    this.showCeilings(true);
    this.controls.enabled = false;
    this.camera.fov = WALK_FOV;
    this.camera.updateProjectionMatrix();
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.placeWalkCamera();
    this.lastTime = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
    this.events.onModeChange?.('walk', this.isLocked);
  }

  /** Para de caminhar. `restore`: volta à câmera de órbita de antes. */
  exitWalk(restore = true): void {
    if (!this.walk) return;
    this.walk = null;
    this.showCeilings(false);
    cancelAnimationFrame(this.frameId);
    this.keys.clear();
    this.dragging = false;
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    if (this.isLocked) document.exitPointerLock();
    this.camera.fov = ORBIT_FOV;
    this.camera.updateProjectionMatrix();
    if (restore && this.orbitBefore) {
      this.camera.position.copy(this.orbitBefore.position);
      this.controls.target.copy(this.orbitBefore.target);
    }
    this.controls.enabled = true;
    this.controls.update();
    this.render();
    this.events.onModeChange?.('orbit', false);
  }

  /**
   * Imagem da cena no tamanho pedido, vista pela câmera `view` (ou a atual), como data URL.
   * Muda o tamanho do desenho, desenha, lê e restaura tudo na mesma tarefa: a tela não pisca e
   * a câmera da vista aberta não muda.
   */
  renderImage(
    widthPx: number,
    heightPx: number,
    view: CameraView | null,
    mime: 'image/png' | 'image/jpeg',
  ): string {
    const camera = this.camera;
    const saved = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      fov: camera.fov,
      aspect: camera.aspect,
      pixelRatio: this.renderer.getPixelRatio(),
    };
    const shot = view ?? this.currentView();
    camera.position.copy(toWorld(shot.position));
    if (shot.mode === 'walk') {
      const { yaw, pitch } = lookAngles(shot.position, shot.target);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    } else {
      camera.lookAt(toWorld(shot.target));
    }
    camera.fov = shot.mode === 'walk' ? WALK_FOV : ORBIT_FOV;
    camera.aspect = widthPx / heightPx;
    camera.updateProjectionMatrix();
    this.showCeilings(shot.mode === 'walk');
    try {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(widthPx, heightPx, false);
      this.render();
      return this.canvas.toDataURL(mime, 0.92);
    } finally {
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      camera.fov = saved.fov;
      camera.aspect = saved.aspect;
      camera.updateProjectionMatrix();
      this.showCeilings(this.walk !== null);
      this.renderer.setPixelRatio(saved.pixelRatio);
      this.resize();
    }
  }

  dispose(): void {
    this.exitWalk(false);
    this.observer.disconnect();
    this.controls.removeEventListener('change', this.render);
    this.controls.dispose();
    if (this.group) disposeGroup(this.group);
    this.materials.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  private get isLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** Tetos dos ambientes: só na caminhada (na órbita tapariam a vista de cima). */
  private showCeilings(visible: boolean): void {
    this.group?.children.forEach((child) => {
      if (child.name.startsWith('ceiling:')) child.visible = visible;
    });
  }

  private placeWalkCamera(): void {
    if (!this.walk) return;
    this.camera.position.copy(toWorld({ x: this.walk.x, y: this.walk.y, z: EYE_MM }));
    this.camera.rotation.set(this.walk.pitch, this.walk.yaw, 0, 'YXZ');
    this.render();
  }

  private input(): WalkInput {
    let forward = 0;
    let strafe = 0;
    for (const code of this.keys) {
      const move = MOVE_KEYS[code];
      if (move) {
        forward += move[0];
        strafe += move[1];
      }
    }
    return {
      forward: Math.sign(forward),
      strafe: Math.sign(strafe),
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  private readonly tick = (time: number) => {
    if (!this.walk) return;
    const dt = Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    const next = walkStep(this.walk, this.input(), dt, this.blockers);
    if (next !== this.walk) {
      this.walk = next;
      this.placeWalkCamera();
    }
    this.frameId = requestAnimationFrame(this.tick);
  };

  /*
   * Teclado na caminhada: ouvido na captura, antes dos atalhos do editor. Teclas sem Ctrl/Alt são
   * da caminhada (W não pode virar a ferramenta Parede); Ctrl+S, Ctrl+Z e Ctrl+3 seguem.
   */
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.code === 'Escape') {
      this.exitWalk();
      return;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = () => {
    this.keys.clear();
    this.dragging = false;
  };

  /** Clique prende o mouse (olhar sem segurar o botão); se o sistema recusar, arrastar funciona. */
  private readonly onMouseDown = () => {
    this.dragging = true;
    if (this.isLocked) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // Sem pointer lock: segue olhando por arraste.
    }
  };

  private readonly onMouseUp = () => {
    this.dragging = false;
  };

  private readonly onMouseMove = (e: MouseEvent) => {
    if (!this.walk || (!this.isLocked && !this.dragging)) return;
    this.walk = look(this.walk, e.movementX, e.movementY);
    this.placeWalkCamera();
  };

  private readonly onLockChange = () => {
    this.dragging = false;
    if (this.walk) this.events.onModeChange?.('walk', this.isLocked);
  };

  private readonly render = () => {
    this.renderer.render(this.scene, this.camera);
  };

  private readonly resize = () => {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  };
}
