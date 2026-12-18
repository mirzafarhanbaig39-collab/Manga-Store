import "@testing-library/jest-dom/vitest";

// Node's experimental Web Storage can shadow jsdom's localStorage.
if (!window.localStorage) {
  const values = new Map();
  Object.defineProperty(window, "localStorage", { configurable: true, value: {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(String(key), String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
  } });
}
