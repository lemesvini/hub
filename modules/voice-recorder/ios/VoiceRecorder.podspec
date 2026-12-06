Pod::Spec.new do |s|
  s.name           = 'VoiceRecorder'
  s.version        = '1.0.0'
  s.summary        = 'Gravação de voz com transcrição ao vivo no aparelho'
  s.description    = 'Grava o microfone em m4a, emite o volume e transcreve com o SpeechAnalyzer.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'Speech', 'Accelerate'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
