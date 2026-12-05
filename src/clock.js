// Test-friendly clock. Tests set global.__fakeNow.
module.exports = { now: () => (global.__fakeNow ? global.__fakeNow() : Date.now()) };
