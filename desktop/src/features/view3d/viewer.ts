import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Group,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Bounds3D, Scene3D } from '@/domain/scene3d/scene';
import {
  buildGroup,
  createMaterials,
  disposeGroup,
  framingFor,
  view3dTheme,
  worldBox,
  type SceneMaterials,
} from './threeScene';

const FOV = 45;

/** O sistema oferece WebGL? (A vista 3D mostra um aviso em vez de quebrar.) */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Renderizador, câmera, luzes e órbita de uma vista 3D aberta (docs/3d.md). Desenha só quando
 * algo muda (câmera, tamanho, cena), sem laço contínuo: poupa a CPU/GPU do notebook.
 */
export class Viewer3D {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 500);
  private readonly controls: OrbitControls;
  private readonly materials: SceneMaterials = createMaterials();
  private readonly observer: ResizeObserver;
  private group: Group | null = null;
  private bounds: Bounds3D | null = null;
  private framed = false;

  constructor(private readonly host: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.setAttribute('aria-label', 'Vista 3D');
    host.appendChild(this.renderer.domElement);

    this.scene.background = new Color(view3dTheme.background);
    this.scene.add(new HemisphereLight('#ffffff', '#5a5650', 1.6));
    this.scene.add(new AmbientLight('#ffffff', 0.35));
    const sun = new DirectionalLight('#ffffff', 1.4);
    sun.position.set(6, 12, 9);
    this.scene.add(sun);

    this.camera.position.set(8, 8, 10);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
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

  /** Troca a cena. A primeira cena com conteúdo é enquadrada; depois a câmera fica onde está. */
  setScene(scene: Scene3D): void {
    if (this.group) {
      this.scene.remove(this.group);
      disposeGroup(this.group);
    }
    this.group = buildGroup(scene, this.materials);
    this.scene.add(this.group);
    this.bounds = scene.bounds;
    if (!this.framed && this.bounds) {
      this.frame();
      this.framed = true;
    }
    this.render();
  }

  /** Enquadra tudo, olhando de cima e de frente. */
  frame(): void {
    if (!this.bounds) return;
    const { position, target } = framingFor(worldBox(this.bounds), FOV, this.camera.aspect);
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.controls.update();
    this.render();
  }

  dispose(): void {
    this.observer.disconnect();
    this.controls.removeEventListener('change', this.render);
    this.controls.dispose();
    if (this.group) disposeGroup(this.group);
    this.materials.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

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
