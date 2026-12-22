// Only the VM tests and the preview tab need flat names for their scripted interactions.
// Keep these aliases out of the distributed application.
module.exports = function exposeApp(app, scope) {
  Object.assign(scope, app.actions, app.resources);
  for (const group of Object.values(app.stateGroups)) {
    for (const key of Object.keys(group)) {
      Object.defineProperty(scope, key === 'snapshot' ? 'state' : key, {
        configurable: true,
        get: () => group[key],
        set: (value) => {
          group[key] = value;
        },
      });
    }
  }
};
