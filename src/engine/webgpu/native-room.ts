import * as THREE from 'three/webgpu';
import { createRoomProbe, ROOM_RIGS } from '@/engine/lighting/RoomEnvironment';
import type { RoomActor, RoomEnvironmentId } from '@/model/project-document';

type RoomTarget = Pick<THREE.RenderTarget, 'texture' | 'dispose'>;

function generateRoomTarget(renderer: THREE.WebGPURenderer, environment: RoomEnvironmentId): RoomTarget {
  const probe = createRoomProbe(environment);
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(probe.scene, 0.04);
  } finally {
    generator.dispose();
    probe.dispose();
  }
}

/** Renderer-owned PMREM targets. The shared scene builder already adds the room lights. */
export class NativeRoomEnvironments {
  private readonly targets = new Map<RoomEnvironmentId, RoomTarget>();
  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly generateTarget: typeof generateRoomTarget = generateRoomTarget,
  ) {}

  apply(scene: THREE.Scene, room?: RoomActor): void {
    if (!room?.enabled || room.ambience <= 0) {
      scene.environment = null;
      scene.environmentIntensity = 1;
      return;
    }
    let target = this.targets.get(room.environment);
    if (!target) {
      target = this.generateTarget(this.renderer, room.environment);
      this.targets.set(room.environment, target);
    }
    const rig = ROOM_RIGS[room.environment] ?? ROOM_RIGS.Studio;
    scene.environment = target.texture;
    scene.environmentIntensity = Math.min(2, Math.max(0, room.ambience / 100) * rig.baseIntensity);
  }

  dispose(): void {
    this.targets.forEach((target) => target.dispose());
    this.targets.clear();
  }
}
