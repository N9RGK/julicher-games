// Exactly-once orders. A player numbers its orders and keeps each until the host has published something that
// includes it; the host takes each number once, in sequence. See docs/networking-library.md, "Orders".
const RESEND_AFTER_MS = 4000;

export class OutgoingOrders {
  constructor() {
    this.unfinished = [];
    this.next = 1;
    this.isNumbered = false;
  }

  add(order) {
    const numbered = { number: this.next++, order, sentAt: Date.now() };
    this.unfinished.push(numbered);
    return numbered;
  }

  finishedUpTo(number) {
    if (this.isNumbered) this.unfinished = this.unfinished.filter(order => order.number > number);
  }

  // A page that was reloaded continues the numbers of its earlier self; a host that lost its memory restarts them.
  continueFrom({ published, taken }) {
    this.finishedUpTo(published);
    this.next = (this.isNumbered ? published : Math.max(published, taken)) + 1;
    this.isNumbered = true;
    for (const order of this.unfinished) order.number = this.next++;
  }

  toSendAgain() {
    for (const order of this.unfinished) order.sentAt = Date.now();
    return this.unfinished;
  }

  get isOverdue() { return this.unfinished.length > 0 && Date.now() - this.unfinished[0].sentAt > RESEND_AFTER_MS; }
}

export class IncomingOrders {
  constructor() {
    this.taken = {};
    this.published = {};
  }

  take(player, number) {
    if (number !== (this.taken[player] ?? 0) + 1) return false;
    this.taken[player] = number;
    return true;
  }

  publish() {
    const news = Object.fromEntries(Object.entries(this.taken).filter(([player, number]) => this.published[player] !== number));
    Object.assign(this.published, news);
    return news;
  }

  learn(published) { Object.assign(this.published, published); }
  replace(published) { this.published = { ...published }; }
  takeOver() { this.taken = { ...this.published }; }
}
