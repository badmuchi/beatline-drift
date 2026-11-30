export class InputController {
  private touchStartX = 0;
  private touchStartY = 0;

  constructor(
    targetElement: HTMLElement,
    onDirection: (dir: -1 | 1) => void,
    onJump: () => void,
    onPause: () => void
  ) {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        onDirection(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        onDirection(1);
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        onJump();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        onPause();
      }
    });

    targetElement.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        if (e.touches.length > 0) {
          this.touchStartX = e.touches[0].clientX;
          this.touchStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );

    targetElement.addEventListener(
      'touchend',
      (e: TouchEvent) => {
        if (e.changedTouches.length > 0) {
          const dx = e.changedTouches[0].clientX - this.touchStartX;
          const dy = e.changedTouches[0].clientY - this.touchStartY;
          if (Math.abs(dy) > Math.abs(dx) && dy < -25) {
            onJump();
          } else if (Math.abs(dx) > 25) {
            onDirection(dx > 0 ? 1 : -1);
          }
        }
      },
      { passive: true }
    );
  }
}
