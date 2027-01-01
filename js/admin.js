// Plain JavaScript on purpose: there is no build step.
module.exports = {};

window.app.initializers.add('default-user-bio', function (app) {
  // The extension ID starts with the package's vendor name, so look it up.
  var id = Object.keys(flarum.extensions).find(function (key) {
    return /-default-user-bio$/.test(key);
  });

  // Flarum 2 uses app.registry, Flarum 1 uses app.extensionData.
  var registry = app.registry || app.extensionData;

  if (!id || !registry) return;

  registry.for(id).registerSetting({
    setting: 'default-user-bio.template',
    type: 'textarea',
    label: 'Bio template for new accounts',
    help: 'Only accounts created from now on get this. Leave it empty to turn it off. Keep the FoF User Bio character limit well above the length of this template.',
    className: 'FormControl',
    rows: 14,
  });
});
