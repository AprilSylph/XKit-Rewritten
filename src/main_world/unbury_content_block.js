export default function unburyContentBlock () {
  const postElement = this;
  const reactKey = Object.keys(postElement).find(key => key.startsWith('__reactFiber'));
  let fiber = postElement[reactKey];

  while (fiber !== null) {
    const { block } = fiber.memoizedProps || {};
    if (block !== undefined) {
      return block;
    } else {
      fiber = fiber.return;
    }
  }
}
