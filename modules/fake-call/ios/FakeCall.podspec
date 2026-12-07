Pod::Spec.new do |s|
  s.name           = 'FakeCall'
  s.version        = '1.0.0'
  s.summary        = 'Chamada falsa com a tela nativa do CallKit'
  s.description    = 'Mostra uma chamada recebida pelo CallKit, disparada na hora ou por push VoIP (PushKit).'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'CallKit', 'Contacts', 'ContactsUI', 'PushKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
