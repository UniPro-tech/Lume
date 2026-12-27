type Comment = {
  body: string;
};

type Lane = {
  entered: number;
  exited: number;
};

export class DanmakuRenderer {
  private lanes: Lane[] = [];
  private disposed = false;

  constructor(private readonly layer: HTMLElement) {}

  async render(comments: Comment[]) {
    if (this.disposed) return;

    const text = comments.map(({ body }) => body).join("");

    await document.fonts
      .load('800 1em "Noto Sans JP Variable"', text)
      .catch(() => []);

    if (this.disposed) return;

    for (const comment of comments) {
      this.renderComment(comment);
    }
  }

  private renderComment({ body }: Comment) {
    if (this.disposed) return;

    const screen = window.innerWidth;
    const height = window.innerHeight;

    if (!screen || !height) return;

    const line = document.createElement("span");
    line.textContent = body;
    this.layer.append(line);

    const width = line.offsetWidth;
    const distance = screen + width;
    const duration = Math.max(4000, (distance / screen) * 2000);

    const speed = distance / duration;
    const lineHeight = line.offsetHeight;

    if (!lineHeight) {
      line.remove();
      return;
    }

    const top = height * 0.14;
    const count = Math.max(1, Math.floor((height - top) / lineHeight));

    const now = performance.now();

    let lane = 0;
    let start = Infinity;

    for (let i = 0; i < count; i++) {
      const prev = this.lanes[i];

      const available = prev
        ? Math.max(now, prev.entered, prev.exited - screen / speed)
        : now;

      if (available < start) {
        start = available;
        lane = i;
      }

      if (start === now) break;
    }

    const delay = start - now;

    if (delay > 5000) {
      line.remove();
      return;
    }

    const gap = lineHeight / 2;

    this.lanes[lane] = {
      entered: start + (width + gap) / speed,
      exited: start + (distance + gap) / speed,
    };

    line.style.top = `${top + lane * lineHeight}px`;

    const animation = line.animate(
      [
        { transform: "translateX(0)" },
        { transform: `translateX(-${distance}px)` },
      ],
      {
        delay,
        duration,
        easing: "linear",
      },
    );

    animation.onfinish = () => line.remove();
  }

  destroy() {
    this.disposed = true;
    this.lanes = [];
    this.layer.replaceChildren();
  }
}
