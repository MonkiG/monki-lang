export const State = Object.freeze({
  Empty: Object.freeze({ tag: "Empty" }),
  Active: Object.freeze({ tag: "Active" }),
  Paid: (ref) => Object.freeze({ tag: "Paid", ref }),
});

export class Cart {
  items;
  #discount;

  constructor({ items, discount }) {
    this.items = items;
    this.#discount = discount;
  }

  static new() {
    return new Cart({ items: [], discount: 0 });
  }

  add(item) {
    return this.items.push(item);
  }

  setDiscount(d) {
    this.#discount = d;
  }

  total() {
    const sub = this.items.reduce((acc, i) => acc + i.subtotal(), 0);
    return sub - sub * this.#discount;
  }

  status() {
    switch (this.items.length) {
      case 0: return State.Empty;
      default: return State.Active;
    }
  }
}
