export default function unburyReactProp (prop) {
  const element = this;
  const reactKey = Object.keys(element).find(key => key.startsWith('__reactFiber'));
  let fiber = element[reactKey];

  while (fiber !== null) {
    const props = fiber.memoizedProps || {};
    if (props?.[prop] !== undefined) {
      return props[prop];
    } else {
      fiber = fiber.return;
    }
  }
}
