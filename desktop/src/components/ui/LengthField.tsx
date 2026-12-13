import { formatLength, parseLength, type LengthUnit, type Mm } from '@/domain/units/length';
import { TextField, type TextFieldProps } from './TextField';

interface LengthFieldProps extends Omit<TextFieldProps, 'value' | 'onCommit'> {
  mm: Mm;
  /** Unidade de exibição e padrão para o que for digitado sem unidade. */
  unit: LengthUnit;
  /** Recebe o valor em mm; devolve mensagem de erro ou null. */
  onCommit: (mm: Mm) => string | null;
}

/**
 * Campo de medida: exibe na unidade do projeto ("3,00 m") e aceita
 * "3,5", "350 cm", "0,8m", "120 mm"… Sem unidade, usa a do projeto.
 */
export function LengthField({ mm, unit, onCommit, ...rest }: LengthFieldProps) {
  return (
    <TextField
      {...rest}
      value={formatLength(mm, unit)}
      onCommit={(text) => {
        const parsed = parseLength(text, unit);
        return parsed.ok ? onCommit(parsed.value) : parsed.error;
      }}
    />
  );
}
