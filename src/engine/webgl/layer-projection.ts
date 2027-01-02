import * as THREE from 'three';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import type { LayerNode } from '@/model/project-document';
import type { Transform3D } from '@/model/project-document';

/** A layer's editing plane expressed in world coordinates, including its parents. */
export function layerDragPlane(t: Transform3D, parentWorld: THREE.Matrix4): THREE.Plane {
  const normal = new THREE.Vector3(0, 0, 1).applyEuler(transformToEuler(t));
  return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, documentToWorld(t.x, t.y, t.z))
    .applyMatrix4(parentWorld);
}

/** Convert a world-space displacement to the parent's local Three.js coordinates. */
export function worldDeltaToParent(delta: THREE.Vector3, parentWorld: THREE.Matrix4): THREE.Vector3 {
  const inverse = parentWorld.clone().invert();
  const origin = new THREE.Vector3().applyMatrix4(inverse);
  return delta.clone().applyMatrix4(inverse).sub(origin);
}

/** Resolve the same evaluated parent transforms used by the scene graph. */
export function resolveProjectedLayer(layers: LayerNode[], id: string, time: number) {
  const visit = (nodes: LayerNode[], parentWorld: THREE.Matrix4, visible: boolean): {
    layer: LayerNode; parentWorld: THREE.Matrix4; visible: boolean;
  } | null => {
    for (const layer of nodes) {
      const shown = visible && layer.visible;
      if (layer.id === id) return { layer, parentWorld, visible: shown };
      if (!layer.children?.length) continue;
      const t = layer.transform;
      const scale = (t.scale ?? 100) / 100;
      const local = new THREE.Matrix4().compose(
        documentToWorld(t.x, t.y, t.z),
        new THREE.Quaternion().setFromEuler(transformToEuler(t)),
        new THREE.Vector3(scale, scale, scale),
      );
      const found = visit(layer.children, parentWorld.clone().multiply(local), shown);
      if (found) return found;
    }
    return null;
  };
  return visit(layers.map((layer) => evaluateLayerAtTime(layer, time, layers)), new THREE.Matrix4(), true);
}
