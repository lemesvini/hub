Pod::Spec.new do |s|
  s.name           = 'VoiceRecorder'
  s.version        = '1.0.0'
  s.summary        = 'Gravação de voz com transcrição ao vivo no aparelho'
  s.description    = 'Grava o microfone em m4a, emite o volume, transcreve com o SpeechAnalyzer e separa quem fala com o FluidAudio.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '17.0'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # O CocoaPods trunk parou na 0.7.8; a 0.18.5 vem da tag do GitHub pelo
  # `extraPods` do expo-build-properties no app.json. Os modelos em
  # DiarizationModels/ são da revisão fixada nesta versão (ModelNames.swift,
  # Repo.diarizer.revision): ao trocar a versão, conferir e baixar de novo.
  s.dependency 'FluidAudio', '0.18.5'
  s.frameworks = 'AVFoundation', 'Speech', 'Accelerate'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  # A pasta inteira (não um glob), pra manter a estrutura e o arquivo oculto
  # .fluidaudio-revision que o FluidAudio exige no modo offline.
  s.resources = ['DiarizationModels']
end
