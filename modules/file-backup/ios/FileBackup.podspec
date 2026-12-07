Pod::Spec.new do |s|
  s.name           = 'FileBackup'
  s.version        = '1.0.0'
  s.summary        = 'Marca arquivos como fora do backup do iCloud'
  s.description    = 'Marca arquivos como fora do backup do iCloud (isExcludedFromBackup)'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
