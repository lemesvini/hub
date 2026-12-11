Pod::Spec.new do |s|
  s.name           = 'BleUart'
  s.version        = '1.0.0'
  s.summary        = 'Linhas de texto por Bluetooth LE (Nordic UART)'
  s.description    = 'Procura, conecta e troca linhas de texto com um aparelho que anuncia o Nordic UART Service.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreBluetooth'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
