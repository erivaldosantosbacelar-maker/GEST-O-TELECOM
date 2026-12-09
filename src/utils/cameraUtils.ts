export type CameraFacing = 'environment' | 'user';

export interface SimpleCameraDevice {
  id: string;
  label: string;
}

const REAR_RE = /back|rear|traseira|environment|world|main|primary/i;
const FRONT_RE = /front|user|frontal|selfie|facetime|integrated|webcam/i;
const AUX_LENS_RE = /wide|ultra|macro|depth|tele|bokeh|tof|infrared|\bir\b/i;

export function inferCameraFacing(label: string): CameraFacing | null {
  if (!label) return null;
  if (REAR_RE.test(label) && !FRONT_RE.test(label)) return 'environment';
  if (FRONT_RE.test(label) && !REAR_RE.test(label)) return 'user';
  return null;
}

export function pickCameraForFacing(
  cameras: SimpleCameraDevice[],
  facing: CameraFacing
): string {
  if (!cameras.length) return '';

  const targetRe = facing === 'environment' ? REAR_RE : FRONT_RE;
  const oppositeRe = facing === 'environment' ? FRONT_RE : REAR_RE;

  const primaryMatch = cameras.find(
    (c) => targetRe.test(c.label) && !oppositeRe.test(c.label) && !AUX_LENS_RE.test(c.label)
  );
  if (primaryMatch) return primaryMatch.id;

  const anyMatch = cameras.find(
    (c) => targetRe.test(c.label) && !oppositeRe.test(c.label)
  );
  if (anyMatch) return anyMatch.id;

  // Common mobile heuristic when labels are generic ("camera2 0", "camera2 1")
  if (cameras.length >= 2) {
    if (facing === 'environment') {
      const idx0 = cameras.find((c) => /\b0\b/.test(c.label));
      return idx0 ? idx0.id : cameras[cameras.length - 1].id;
    }
    const idx1 = cameras.find((c) => /\b1\b/.test(c.label));
    return idx1 ? idx1.id : cameras[0].id;
  }

  return facing === 'environment' ? cameras[0].id : cameras[cameras.length - 1].id;
}

export function buildCameraConstraintCandidates(
  facing: CameraFacing,
  preferredDeviceId: string,
  cameras: SimpleCameraDevice[]
): MediaTrackConstraints[] {
  const candidates: MediaTrackConstraints[] = [];
  const baseRes: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };

  if (preferredDeviceId) {
    candidates.push({ deviceId: { exact: preferredDeviceId }, ...baseRes });
  }

  candidates.push({ facingMode: { exact: facing }, ...baseRes });
  candidates.push({ facingMode: facing, ...baseRes });

  for (const dev of cameras) {
    if (dev.id !== preferredDeviceId) {
      candidates.push({ deviceId: { exact: dev.id }, ...baseRes });
    }
  }

  // Final unconstrained fallback so desktop webcams still open if specific constraints fail
  candidates.push({ facingMode: facing === 'environment' ? 'user' : 'environment', ...baseRes });
  candidates.push({ ...baseRes });

  return candidates;
}

export function formatCameraErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : 'Erro desconhecido';
  const low = raw.toLowerCase();

  if (low.includes('notallowed') || low.includes('permission') || low.includes('denied')) {
    return 'Permissão da câmera bloqueada pelo navegador. Libere o acesso à câmera nas configurações do site ou digite o código abaixo.';
  }
  if (low.includes('notfound') || low.includes('requested device not found') || low.includes('no cameras')) {
    return 'Nenhuma câmera disponível foi detectada neste dispositivo. Digite ou bipe o código no campo abaixo.';
  }
  if (low.includes('notreadable') || low.includes('trackstart') || low.includes('in use')) {
    return 'A câmera está ocupada por outro aplicativo. Feche-o e clique em "Tentar novamente".';
  }
  if (low.includes('https') || low.includes('secure') || low.includes('insecure')) {
    return 'O navegador exige conexão segura (HTTPS) para abrir a câmera.';
  }
  return 'Não foi possível iniciar esta câmera. Tente alternar entre Câmera Traseira e Frontal ou digite o código abaixo.';
}
