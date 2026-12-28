import * as THREE from "three";

/** Screen-only camera. Never writes to the tracked headset camera or XR origin. */
export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(62, 1, .05, 1800);
  private ready = false;
  private inverse = new THREE.Quaternion();
  private look = new THREE.Vector3();
  private target = new THREE.Vector3();

  reset() { this.ready = false; }

  update(position: THREE.Vector3, orientation: THREE.Quaternion, ahead: THREE.Vector3, speed: number, boosting: boolean, dt: number) {
    const pace = THREE.MathUtils.clamp(speed / 160, 0, 1);
    const aim = !this.ready || dt <= 0 ? 1 : 1 - Math.exp(-9 * dt);
    // Smooth the look direction in pilot space. Lagging the world position
    // added speed / followRate metres to the boom, especially during nitro.
    const portrait = THREE.MathUtils.clamp((1.16 - this.camera.aspect) / .6, 0, 1);
    const height = 4.65, distance = 7.95 + portrait * 2.9;
    this.inverse.copy(orientation).invert();
    this.look.copy(ahead).sub(position).applyQuaternion(this.inverse);
    const depth = Math.max(8, -this.look.z);
    this.look.set(
      THREE.MathUtils.clamp(this.look.x / depth, -.135, .135) * 10,
      THREE.MathUtils.clamp((this.look.y - .7) / depth, -.12, .12) * 3 - 1.08 + portrait * 1.1,
      -8
    );
    this.target.lerp(this.look, aim);
    this.camera.position.set(0, height, distance).applyQuaternion(orientation).add(position);
    this.camera.up.set(0, 1, 0).applyQuaternion(orientation);
    this.camera.lookAt(this.look.copy(this.target).applyQuaternion(orientation).add(position));
    this.camera.fov += (62 + pace * 2 + (boosting ? 2 : 0) - this.camera.fov) * aim;
    this.camera.updateProjectionMatrix();
    this.ready = true;
  }
}
