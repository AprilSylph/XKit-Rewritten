export default function unburyReactProp (propName) {
  const element = this;
  const reactKey = Object.keys(element).find(key => key.startsWith('__reactFiber'));
  let fiber = element[reactKey];

  while (fiber !== null) {
    const props = fiber.memoizedProps || {};
    if (props?.[propName] !== undefined) {
      return props[propName];
    } else {
      fiber = fiber.return;
    }
  }
}
