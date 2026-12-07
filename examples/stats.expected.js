export class Stats {
  /**
   * Raw samples.
   * @type {number[]}
   */
  values;
  #label;

  constructor({ values, label }) {
    this.values = values;
    this.#label = label;
  }

  /**
   * Creates an empty set with a label.
   * @param {string} label
   * @returns {Stats}
   */
  static new(label) {
    return new Stats({ values: [], label });
  }

  /**
   * Adds every value from `xs`.
   * @param {number[]} xs
   */
  addAll(xs) {
    for (const x of xs) {
      this.values.push(x);
    }
  }

  /**
   * Sum of the first `n` values.
   * @param {number} n
   * @returns {number}
   */
  sumFirst(n) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      total += this.values[i] ?? 0;
    }
    return total;
  }

  /**
   * Index of the first negative value, or -1.
   * @returns {number}
   */
  firstNegative() {
    let found = -1;
    for (const [i, v] of this.values.entries()) {
      if (v < 0) {
        found = i;
        break;
      }
    }
    return found;
  }

  /**
   * Counts non-zero values above `limit`.
   * @param {number} limit
   * @returns {number}
   */
  countAbove(limit) {
    let count = 0;
    for (const v of this.values) {
      if (v === 0) {
        continue;
      }
      if (v > limit) {
        count += 1;
      }
    }
    return count;
  }

  /**
   * How many times `x` can be halved before dropping below 1.
   * @param {number} x
   * @returns {number}
   */
  static halvings(x) {
    let n = x;
    let count = 0;
    while (n >= 1) {
      n /= 2;
      count += 1;
    }
    return count;
  }

  /**
   * Smallest power of two greater than or equal to `x`.
   * @param {number} x
   * @returns {number}
   */
  static nextPow2(x) {
    let p = 1;
    while (true) {
      if (p >= x) {
        break;
      }
      p *= 2;
    }
    return p;
  }

  /**
   * Counts the vowels in the label.
   * @returns {number}
   */
  #vowels() {
    let n = 0;
    for (const c of this.#label) {
      if ("aeiou".includes(c)) {
        n += 1;
      }
    }
    return n;
  }

  /**
   * Human-readable summary.
   * @returns {string}
   */
  summary() {
    return `${this.#label}: ${this.values.length} values, ${this.#vowels()} vowels`;
  }
}
