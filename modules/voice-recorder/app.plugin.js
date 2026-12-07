// Config plugin do voice-recorder.
//
// O FluidAudio 0.18.5 usa o nível de acesso `package` do Swift, que exige a
// flag `-package-name`. O SwiftPM passa essa flag sozinho, mas o podspec do
// FluidAudio não, e o build pelo CocoaPods falha com "the package access level
// used on ... requires a package name". Aqui ela é adicionada só ao target
// FluidAudio, no post_install do Podfile gerado.
const { withPodfile } = require("expo/config-plugins");

const MARKER = "# voice-recorder: -package-name do FluidAudio";

const SNIPPET = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      next unless target.name == 'FluidAudio'
      target.build_configurations.each do |build_config|
        build_config.build_settings['OTHER_SWIFT_FLAGS'] = '$(inherited) -package-name FluidAudio'
      end
    end
`;

module.exports = function withVoiceRecorder(config) {
  return withPodfile(config, (config) => {
    const podfile = config.modResults.contents;
    if (podfile.includes(MARKER)) return config;

    const hook = "post_install do |installer|";
    if (!podfile.includes(hook)) {
      throw new Error("[voice-recorder] post_install não encontrado no Podfile.");
    }
    config.modResults.contents = podfile.replace(hook, hook + SNIPPET);
    return config;
  });
};
