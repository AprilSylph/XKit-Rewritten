export default function unburyReactProp (propName) {
  const element = this;
  const reactKey = Object.keys(element).find(key => key.startsWith('__reactFiber'));
  let fiber = element[reactKey];

  while (fiber !== null) {
    const { [propName]: prop } = fiber.memoizedProps || {};
    if (prop !== undefined) {
      return prop;
    } else {
      fiber = fiber.return;
    }
  }
}
