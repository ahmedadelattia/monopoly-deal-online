// Which opponent's house is in front. The rule that matters: the table never
// turns to another house by itself while someone is touching it or choosing
// something, nor after they have swiped to one themselves this turn.

export class HouseView {
  /** Position in an endless row of houses; seat = place mod players. */
  private place = 0;
  private moved = false;
  private turn = "";
  private touching = false;
  private occupied = false;
  private listeners = new Set<() => void>();

  current = () => this.place;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  /** Seat of a place, for a row of `n` houses. */
  static seat(place: number, n: number) {
    return n > 0 ? ((place % n) + n) % n : 0;
  }

  /** The viewer chose this themselves. */
  step(by: number) { this.moved = true; this.go(this.place + by); }
  jump(seat: number, n: number, across = 1) { this.moved = true; this.go(this.nearest(seat, n, across)); }

  touch(down: boolean) { this.touching = down; }
  /** Choosing, paying or picking a target. */
  busy(on: boolean) { this.occupied = on; }

  /** Something happened at this house. Goes there unless that would pull the
   *  table away from what the viewer is doing. */
  follow(seat: number, n: number, turn: string, across = 1): boolean {
    if (turn !== this.turn) { this.turn = turn; this.moved = false; }
    if (seat < 0 || this.touching || this.occupied || this.moved) return false;
    this.go(this.nearest(seat, n, across));
    return true;
  }

  /** The closest place where this house is in sight, which is here when it
   *  already is. */
  private nearest(seat: number, n: number, across: number) {
    const now = HouseView.seat(this.place, n);
    if (across > 1) {
      const ahead = HouseView.seat(seat - now, n);
      if (ahead < across) return this.place;
      const on = ahead - across + 1;
      const back = n - ahead;
      return this.place + (on <= back ? on : -back);
    }
    let by = seat - now;
    if (by > n / 2) by -= n;
    if (by < -n / 2) by += n;
    return this.place + by;
  }

  private go(place: number) {
    if (place === this.place) return;
    this.place = place;
    this.listeners.forEach((l) => l());
  }
}
