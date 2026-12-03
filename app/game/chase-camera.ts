import * as THREE from "three";

/** Screen-only camera. Never writes to the tracked headset camera or XR origin. */
export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(68, 1, .05, 1800);
  private ready = false;
  private target = new THREE.Vector3();
  private desired = new THREE.Vector3();
  private up = new THREE.Vector3();

  reset() { this.ready = false; }

  update(position: THREE.Vector3, orientation: THREE.Quaternion, ahead: THREE.Vector3, speed: number, boosting: boolean, dt: number) {
    const pace = THREE.MathUtils.clamp(speed / 160, 0, 1);
    const snap = !this.ready || dt <= 0;
    const follow = snap ? 1 : 1 - Math.exp(-10 * dt);
    const aim = snap ? 1 : 1 - Math.exp(-7 * dt);
    // Stay in the track's local frame, including banked turns and vertical loops.
    this.desired.set(0, 3.8 + pace * .5, 9 + pace * 1.5 + (boosting ? 1 : 0)).applyQuaternion(orientation).add(position);
    this.camera.position.lerp(this.desired, follow);
    this.up.set(0, 1, 0).applyQuaternion(orientation);
    this.camera.up.lerp(this.up, aim).normalize();
    if (snap) this.camera.up.copy(this.up);
    this.target.lerp(ahead, aim);
    this.camera.lookAt(this.target);
    this.camera.fov += (68 + pace * 7 + (boosting ? 5 : 0) - this.camera.fov) * aim;
    this.camera.updateProjectionMatrix();
    this.ready = true;
  }
}
