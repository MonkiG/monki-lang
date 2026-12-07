export class Item {
  name;
  price;
  qty;

  constructor({ name, price, qty }) {
    this.name = name;
    this.price = price;
    this.qty = qty;
  }

  subtotal() {
    return this.price * this.qty;
  }
}
