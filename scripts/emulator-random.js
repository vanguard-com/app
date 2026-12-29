// The emulator's ARM translation breaks Math.random, so every screen gets the same name and none opens.
(function () {
  var seed = (Date.now() % 2147483646) + 1;
  Math.random = function () {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
})();
