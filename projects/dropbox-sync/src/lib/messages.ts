import { SyncErrorCode } from '@ng-ar/dropbox-sync/headless';

export const syncMessages = {
  unverified: ['Dropbox connection saved. Waiting for verification.', 'Dropbox இணைப்பு சேமிக்கப்பட்டது. சரிபார்ப்புக்காகக் காத்திருக்கிறது.', 'Dropbox संयोजनं रक्षितम्। सत्यापनं प्रतीक्षते।'],
  waitingNetwork: ['Waiting for an eligible network', 'தகுந்த பிணையத்திற்காகக் காத்திருக்கிறது', 'योग्यं जालं प्रतीक्षते'],
  waitingRetry: ['Waiting to retry', 'மீண்டும் முயலக் காத்திருக்கிறது', 'पुनःप्रयत्नं प्रतीक्षते'],
  metered: ['Metered network', 'அளவிடப்படும் பிணையம்', 'परिमितं जालम्'],
  progressTitle: ['Backup progress', 'காப்புப்பிரதி முன்னேற்றம்', 'सञ्चयप्रगतिः'],
  showProgress: ['Show progress', 'முன்னேற்றத்தைக் காட்டு', 'प्रगतिं दर्शय'],
  background: ['Continue in background', 'பின்னணியில் தொடரவும்', 'पृष्ठभूमौ प्रवर्तस्व'],
  hideProgress: ['Hide progress', 'முன்னேற்றத்தை மறை', 'प्रगतिं गोपय'],
  closeProgress: ['Close', 'மூடு', 'पिधेहि'],
  stopOperation: ['Cancel operation', 'செயலை ரத்துசெய்', 'कार्यं निरस्य'],
  operationComplete: ['Operation completed', 'செயல் முடிந்தது', 'कार्यं पूर्णम्'],
  restoreCompleted: ['Restore applied', 'மீட்டமைப்பு நிறைவடைந்தது', 'पुनर्स्थापनं सम्पन्नम्'],
  operationInterrupted: ['Operation interrupted', 'செயல் இடைநிறுத்தப்பட்டது', 'कार्यं बाधितम्'],
  uploadNeedsVerification: ['Verify the pending upload', 'நிலுவைப் பதிவேற்றத்தைச் சரிபார்க்கவும்', 'अपूर्णम् आरोहणं सत्यापयतु'],
  manualNetworkUnavailable: ['Operation ended because the network was unavailable', 'பிணையம் இல்லாததால் செயல் முடிவடைந்தது', 'जालाभावात् कार्यं समाप्तम्'],
  operationFailed: ['Operation needs attention', 'செயலைச் சரிபார்க்கவும்', 'कार्यं परीक्षस्व'],
  progressUnavailable: ['This action is no longer available.', 'இந்தச் செயல் இப்போது கிடைக்கவில்லை.', 'इदं कार्यम् अधुना अनुपलब्धम्।'],
  compressing: ['Compressing', 'சுருக்கப்படுகிறது', 'सङ्कोचनम्'],
  encrypting: ['Encrypting', 'மறைகுறியாக்கப்படுகிறது', 'गूढीकरणम्'],
  uploading: ['Uploading', 'பதிவேற்றப்படுகிறது', 'आरोहणम्'],
  downloading: ['Downloading', 'பதிவிறக்கப்படுகிறது', 'अवरोहणम्'],
  verifying: ['Verifying remote backup', 'தொலைநிலைக் காப்புப்பிரதி சரிபார்க்கப்படுகிறது', 'दूरस्थसञ्चयस्य सत्यापनम्'],
  validating: ['Validating and decrypting', 'சரிபார்த்து மறைகுறி நீக்கப்படுகிறது', 'सत्यापनं गूढविमोचनं च'],
  notifications: ['Transfer notifications', 'பரிமாற்ற அறிவிப்புகள்', 'सञ्चरणसूचनाः'],
  notificationsHelp: ['Android can show transfer progress and cancellation controls. Transfers can continue when notifications are disabled.', 'Android பரிமாற்ற முன்னேற்றத்தையும் ரத்துசெய்யும் கட்டுப்பாட்டையும் காட்டலாம். அறிவிப்புகள் முடக்கப்பட்டாலும் பரிமாற்றம் தொடரலாம்.', 'Android सञ्चरणप्रगतिं निरसनविकल्पं च दर्शयितुं शक्नोति। सूचनासु निष्क्रियास्वपि सञ्चरणं प्रवर्तेत।'],
  notificationOn: ['Notifications are available', 'அறிவிப்புகள் கிடைக்கின்றன', 'सूचनाः उपलब्धाः'],
  allowNotifications: ['Allow notifications', 'அறிவிப்புகளை அனுமதி', 'सूचनाः अनुमन्यस्व'],
  notificationSettings: ['Android notification settings', 'Android அறிவிப்பு அமைப்புகள்', 'Android सूचनाविन्यासाः'],
  restoreResult: ['View restore result', 'மீட்டெடுப்பு முடிவைக் காண்க', 'पुनर्स्थापनफलम् पश्य'],
  nativeSubmitted: ['Dropbox is processing this request. It may continue if you leave this page.',
    'Dropbox இந்தக் கோரிக்கையைச் செயல்படுத்துகிறது. இந்தப் பக்கத்திலிருந்து வெளியேறினாலும் அது தொடரலாம்.',
    'Dropbox एतां याचनां संसाधयति। पृष्ठं त्यक्तेऽपि कार्यं प्रवर्तेत।'],
  reviewLatest: ['Review latest backup', 'சமீபத்திய காப்புப்பிரதியை மதிப்பாய்வு செய்', 'नवीनतमं सञ्चयं समीक्षस्व'],
  freshReview: ['Review again', 'மீண்டும் மதிப்பாய்வு செய்', 'पुनः समीक्षस्व'],
  statusConnected: ['Connected', 'இணைக்கப்பட்டது', 'संयोजितम्'],
  statusDisconnected: ['Disconnected', 'இணைக்கப்படவில்லை', 'असंयोजितम्'],
  protectionEnabled: ['Password protection enabled', 'கடவுச்சொல் பாதுகாப்பு இயக்கப்பட்டுள்ளது', 'गुप्तशब्दरक्षा सक्रियास्ति'],
  connectHelp: ['Connect Dropbox to create and restore backups. Password protection depends on your app settings.',
    'காப்புப்பிரதிகளை உருவாக்கவும் மீட்டெடுக்கவும் Dropbox உடன் இணையுங்கள். கடவுச்சொல் பாதுகாப்பு செயலி அமைப்புகளைப் பொறுத்தது.',
    'सञ्चयप्रतयः निर्मातुं पुनःस्थापयितुं च Dropbox संयोजयन्तु। गुप्तशब्दरक्षा अनुप्रयोगस्य विन्यासाधीना।'],
  hostLocked: ['Unlock the app to access Dropbox Sync.', 'Dropbox ஒத்திசைவைப் பயன்படுத்த செயலியைத் திறக்கவும்.', 'Dropbox समन्वयाय अनुप्रयोगम् उद्घाटयन्तु।'],
  lastAttempt: ['Last attempt', 'கடைசி முயற்சி', 'अन्तिमः प्रयासः'],
  lastRestore: ['Last restore', 'கடைசி மீட்டமைப்பு', 'अन्तिमं पुनःस्थापनम्'],
  latest: ['Latest', 'சமீபத்தியது', 'नवीनतमा'],
  unknownDate: ['Date unavailable', 'தேதி கிடைக்கவில்லை', 'दिनाङ्कः अनुपलब्धः'],
  settingsUnavailable: ['Connect Dropbox to edit backup settings.', 'காப்புப்பிரதி அமைப்புகளை மாற்ற Dropbox உடன் இணையுங்கள்.', 'सञ्चयविन्यासं परिवर्तयितुं Dropbox संयोजयन्तु।'],
  readOnly: ['Your app permits preview only.', 'உங்கள் செயலியில் முன்னோட்டம் மட்டுமே அனுமதிக்கப்படுகிறது.', 'अनुप्रयोगे पूर्वावलोकनमेव अनुमतम्।'],
  setupHelp: ['Keep the password somewhere safe. You will need it to restore this backup.',
    'கடவுச்சொல்லைப் பாதுகாப்பாக வையுங்கள். இந்தக் காப்புப்பிரதியை மீட்டெடுக்க அது தேவைப்படும்.',
    'गुप्तशब्दं सुरक्षितस्थाने रक्षन्तु। अस्याः सञ्चयप्रतेः पुनःस्थापनाय सः आवश्यकः।'],
  unlockHelp: ['Enter the original password for this backup.', 'இந்தக் காப்புப்பிரதியின் அசல் கடவுச்சொல்லை உள்ளிடவும்.', 'अस्याः सञ्चयप्रतेः मूलगुप्तशब्दं लिखन्तु।'],
  disconnectHelp: ['Disconnect this device from Dropbox. Existing Dropbox backups remain available.',
    'இந்தச் சாதனத்தின் Dropbox இணைப்பைத் துண்டிக்கவும். ஏற்கனவே உள்ள காப்புப்பிரதிகள் Dropbox இல் தொடரும்.',
    'अस्य उपकरणस्य Dropbox सम्बन्धं विच्छिन्दन्तु। विद्यमानाः सञ्चयप्रतयः Dropbox मध्ये तिष्ठन्ति।'],
  workingBackup: ['Checking and backing up', 'சரிபார்த்துக் காப்பெடுக்கிறது', 'परीक्षणं सञ्चयनं च प्रचलति'],
  workingPreview: ['Verifying selected backup', 'தேர்ந்த காப்புப்பிரதியைச் சரிபார்க்கிறது', 'चिता सञ्चयप्रतिः सत्याप्यते'],
  workingRestore: ['Restoring backup', 'காப்புப்பிரதியை மீட்டெடுக்கிறது', 'सञ्चयप्रतिः पुनःस्थाप्यते'],
  workingConnection: ['Checking Dropbox connection', 'Dropbox இணைப்பைச் சரிபார்க்கிறது', 'Dropbox सम्बन्धः परीक्ष्यते'],
  connecting: ['Connecting to Dropbox', 'Dropbox உடன் இணைக்கிறது', 'Dropbox इत्यनेन सम्बध्यते'],
  listingBackups: ['Checking existing backups', 'இருக்கும் காப்புப்பிரதிகளைச் சரிபார்க்கிறது', 'विद्यमानानि सञ्चयनानि परीक्ष्यन्ते'],
  preparingBackup: ['Preparing backup', 'காப்புப்பிரதியைத் தயாரிக்கிறது', 'सञ्चयनं सज्जीक्रियते'],
  verifyingUpload: ['Verifying uploaded backup', 'பதிவேற்றிய காப்புப்பிரதியைச் சரிபார்க்கிறது', 'आरोहितं सञ्चयनं सत्याप्यते'],
  updatingPassword: ['Updating backup password', 'காப்புப்பிரதி கடவுச்சொல்லைப் புதுப்பிக்கிறது', 'सञ्चयनकूटशब्दः नवीक्रियते'],
  cancelling: ['Cancelling', 'ரத்துசெய்கிறது', 'निरस्यते'],
  backupVerified: ['Backup uploaded and verified', 'காப்புப்பிரதி பதிவேற்றப்பட்டுச் சரிபார்க்கப்பட்டது', 'सञ्चयनम् आरोहितं सत्यापितं च'],
  showNew: ['Show new password', 'புதிய கடவுச்சொல்லைக் காட்டு', 'नूतनगुप्तशब्दं दर्शयन्तु'],
  hideNew: ['Hide new password', 'புதிய கடவுச்சொல்லை மறை', 'नूतनगुप्तशब्दं गोपयन्तु'],
  showConfirm: ['Show confirmation password', 'உறுதிப்படுத்தும் கடவுச்சொல்லைக் காட்டு', 'पुष्टिगुप्तशब्दं दर्शयन्तु'],
  hideConfirm: ['Hide confirmation password', 'உறுதிப்படுத்தும் கடவுச்சொல்லை மறை', 'पुष्टिगुप्तशब्दं गोपयन्तु'],
  met: ['Met', 'பூர்த்தியானது', 'पूर्णम्'],
  match: ['Passwords match', 'கடவுச்சொற்கள் பொருந்துகின்றன', 'गुप्तशब्दौ समानौ'],
  mismatch: ['Passwords differ', 'கடவுச்சொற்கள் பொருந்தவில்லை', 'गुप्तशब्दौ भिन्नौ'],
  recoveryTitle: ['Review Dropbox backup history', 'Dropbox காப்புப்பிரதி வரலாற்றை மதிப்பாய்வு செய்யவும்', 'Dropbox सञ्चयन-इतिहासं समीक्षताम्'],
  emptyRecoveryHelp: ['The previously verified backups are no longer listed in Dropbox. Review and confirm a new backup of your local data.', 'முன்பு சரிபார்க்கப்பட்ட காப்புப்பிரதிகள் Dropbox இல் இல்லை. உள்ளூர் தரவின் புதிய காப்புப்பிரதியை மதிப்பாய்வு செய்து உறுதிப்படுத்தவும்.', 'पूर्वसत्यापितानि सञ्चयनानि Dropbox मध्ये न दृश्यन्ते। स्थानीयदत्तांशस्य नूतनं सञ्चयनं समीक्ष्य दृढीकुरुत।'],
  reviewNewBackup: ['Review new backup', 'புதிய காப்புப்பிரதியை மதிப்பாய்வு செய்யவும்', 'नूतनं सञ्चयनं समीक्षताम्'],
  pendingRecoveryHelp: ['The previous Dropbox upload has not been verified. Refresh to check the current history. New Dropbox backups are paused.', 'முந்தைய Dropbox பதிவேற்றம் சரிபார்க்கப்படவில்லை. தற்போதைய வரலாற்றைச் சரிபார்க்கப் புதுப்பிக்கவும். புதிய Dropbox காப்புப்பிரதிகள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.', 'पूर्वं Dropbox-आरोहणं सत्यापितं नास्ति। वर्तमानवृत्तान्तं परीक्षितुं नवीकुरुत। नूतनाः Dropbox-सञ्चयप्रतयः स्थगिताः सन्ति।'],
  pendingAbandonable: ['The upload file is absent and backup history is unchanged. You can abandon this attempt without deleting any Dropbox files.', 'பதிவேற்றக் கோப்பு இல்லை; காப்புப்பிரதி வரலாறும் மாறவில்லை. Dropbox கோப்புகள் எதையும் நீக்காமல் இந்த முயற்சியைக் கைவிடலாம்.', 'आरोहितसञ्चिका नास्ति, सञ्चयवृत्तान्तश्च अपरिवर्तितः। Dropbox-सञ्चिकाः अनपसार्य एषः प्रयासः त्यक्तुं शक्यते।'],
  pendingMissing: ['The upload file is missing and backup history has changed. The recovery record has been kept, and new Dropbox backups are paused.', 'பதிவேற்றக் கோப்பு இல்லை; காப்புப்பிரதி வரலாறு மாறியுள்ளது. மீட்புப் பதிவு பாதுகாக்கப்பட்டுள்ளது. புதிய Dropbox காப்புப்பிரதிகள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.', 'आरोहितसञ्चिका नास्ति, सञ्चयवृत्तान्तश्च परिवर्तितः। पुनर्प्राप्तिलेखः रक्षितः, नूतनाः Dropbox-सञ्चयप्रतयः स्थगिताः।'],
  pendingDifferentFile: ['The file at the upload path does not match the recorded backup. The recovery record has been kept, and new Dropbox backups are paused.', 'பதிவேற்றப் பாதையிலுள்ள கோப்பு பதிவு செய்யப்பட்ட காப்புப்பிரதியுடன் பொருந்தவில்லை. மீட்புப் பதிவு பாதுகாக்கப்பட்டுள்ளது. புதிய Dropbox காப்புப்பிரதிகள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.', 'आरोहणमार्गे सञ्चिका लेखितसञ्चयप्रत्या सह न मेलति। पुनर्प्राप्तिलेखः रक्षितः, नूतनाः Dropbox-सञ्चयप्रतयः स्थगिताः।'],
  pendingUnreadable: ['The browser could not read the upload recovery record. It has been left in place, and new Dropbox backups are paused.', 'பதிவேற்ற மீட்புப் பதிவை உலாவியால் படிக்க முடியவில்லை. அந்தப் பதிவு அப்படியே உள்ளது. புதிய Dropbox காப்புப்பிரதிகள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.', 'आरोहणस्य पुनर्प्राप्तिलेखं जालदर्शकः पठितुं नाशक्नोत्। सः तथैव स्थापितः, नूतनाः Dropbox-सञ्चयप्रतयः स्थगिताः।'],
  pendingManualOption: ['You can review available Dropbox backups or use Manual Backup if your app offers it.', 'கிடைக்கும் Dropbox காப்புப்பிரதிகளை மதிப்பாய்வு செய்யலாம் அல்லது உங்கள் செயலியில் இருந்தால் கைமுறை காப்புப்பிரதியைப் பயன்படுத்தலாம்.', 'उपलब्धाः Dropbox-सञ्चयप्रतयः समीक्षितुं शक्यन्ते। अनुप्रयोगे उपलब्धं चेत् हस्तचालितसञ्चयनं कर्तुं शक्यते।'],
  browserAbandonWarning: ['This removes the local record for this attempt after checking Dropbox again. It does not delete any Dropbox files.', 'Dropbox-ஐ மீண்டும் சரிபார்த்த பின் இந்த முயற்சியின் உள்ளூர்ப் பதிவு அகற்றப்படும். Dropbox கோப்புகள் எதுவும் நீக்கப்படாது.', 'Dropbox पुनः परीक्ष्य अस्य प्रयासस्य स्थानीयलेखः अपसार्यते। कापि Dropbox-सञ्चिका नापसार्यते।'],
  permissionError: ['Dropbox denied access to this operation.', 'இந்தச் செயலைச் செய்ய Dropbox அனுமதிக்கவில்லை.', 'Dropbox अस्य कार्यस्य अनुमतिं न दत्तवान्।'],
  settings: ["Settings","அமைப்புகள்","विन्यासः"],
  frequency: ["Frequency","அடிக்கடி","आवृत्तिः"],
  manual: ["Manual","கைமுறை","हस्तचालितम्"],
  off: ["Off","நிறுத்தப்பட்டது","निष्क्रियम्"],
  daily: ["Daily","தினமும்","प्रतिदिनम्"],
  weekly: ["Weekly","வாரந்தோறும்","प्रतिसप्ताहम्"],
  time: ["Preferred time","விருப்ப நேரம்","इष्टसमयः"],
  weekday: ["Weekday","வார நாள்","सप्ताहदिनम्"],
  network: ["Network","பிணையம்","जालम्"],
  connected: ["Any connected network","இணைக்கப்பட்ட எந்தப் பிணையமும்","यत्किमपि संयोजितं जालम्"],
  wifi: ["Wi-Fi only","Wi-Fi மட்டும்","केवलं Wi-Fi"],
  unmetered: ["Unmetered network","அளவிடப்படாத பிணையம்","अपरिमितं जालम्"],
  save: ["Save settings","அமைப்புகளைச் சேமி","सेटिङ्ग्स् रक्षन्तु"],
  setup: ["Set backup password","காப்புப்பிரதிக் கடவுச்சொல்லை அமை","सञ्चयप्रतिगुप्तशब्दं स्थापयन्तु"],
  unlock: ["Unlock backups","காப்புப்பிரதிகளைத் திற","सञ्चयप्रतीः उद्घाटयन्तु"],
  forgot: ["Review password reset","கடவுச்சொல் மீட்டமைப்பைச் சரிபார்","गुप्तशब्द-पुनःस्थापनं समीक्षन्ताम्"],
  resume: ["Resume password reset","கடவுச்சொல் மீட்டமைப்பைத் தொடர்","गुप्तशब्द-पुनःस्थापनं पुनरारभन्ताम्"],
  reset: ["Reset password","கடவுச்சொல்லை மீட்டமை","गुप्तशब्दं पुनः स्थापयन्तु"],
  biometricReset: ['Verify with biometrics', 'உயிரளவியல் மூலம் சரிபார்', 'जैवमित्या सत्यापय'],
  biometricDisabled: ['Biometrics are disabled in the app.', 'செயலியில் உயிரளவியல் முடக்கப்பட்டுள்ளது.', 'अनुप्रयोगे जैवमितिः निष्क्रिया।'],
  biometricUnavailable: ['Biometric verification is unavailable.', 'உயிரளவியல் சரிபார்ப்பு கிடைக்கவில்லை.', 'जैवमितिसत्यापनं नोपलभ्यते।'],
  biometricBusy: ['Biometric verification is temporarily busy.', 'உயிரளவியல் சரிபார்ப்பு தற்காலிகமாகப் பயன்பாட்டில் உள்ளது.', 'जैवमितिसत्यापनं तात्कालिकं व्यस्तम्।'],
  biometricVerified: ['Verified. Review the files before confirming the reset.', 'சரிபார்க்கப்பட்டது. மீட்டமைப்பை உறுதிசெய்வதற்கு முன் கோப்புகளைப் பாருங்கள்.', 'सत्यापितम्। पुनःस्थापनात् पूर्वं सञ्चिकाः समीक्षस्व।'],
  biometricVerifyAgain: ['Verify again to continue, or cancel and start a new reset.', 'தொடர மீண்டும் சரிபார்க்கவும் அல்லது ரத்துசெய்து புதிய மீட்டமைப்பைத் தொடங்கவும்.', 'अग्रे गन्तुं पुनः सत्यापयतु अथवा निरस्य नूतनं पुनःस्थापनम् आरभताम्।'],
  resetWarning: ["This can permanently delete the reviewed backups. Verify the account and every listed file before confirming.","பட்டியலிட்ட காப்புப்பிரதிகள் நிரந்தரமாக நீக்கப்படலாம். உறுதிப்படுத்துமுன் கணக்கையும் ஒவ்வொரு கோப்பையும் சரிபார்க்கவும்.","समीक्षिताः सञ्चयप्रतयः स्थायिरूपेण लुप्ताः भवितुम् अर्हन्ति। पुष्टेः पूर्वं खातां सर्वाणि सञ्चिकानि च परीक्षन्ताम्।"],
  pending: ["Local changes are pending.","உள்ளூர் மாற்றங்கள் நிலுவையில் உள்ளன.","स्थानीयपरिवर्तनानि अवशिष्टानि।"],
  stale: ["Backup history needs a fresh verification.","காப்புப்பிரதி வரலாற்றை மீண்டும் சரிபார்க்க வேண்டும்.","सञ्चयप्रतिवृत्तान्तस्य नूतनसत्यापनम् आवश्यकम्।"],
  limits: ["Backup limits","காப்புப்பிரதி வரம்புகள்","सञ्चयप्रतिमर्यादाः"],
  size: ["Maximum bytes","அதிகபட்ச பைட்டுகள்","अधिकतमाः बैट्"],
  retention: ["Backups to retain","வைத்திருக்க வேண்டிய பிரதிகள்","रक्षणीयसञ्चयप्रतिसङ्ख्या"],
  retentionWarning: ["Authorize future cleanup under the app’s retention policy after a verified upload.","உறுதிசெய்யப்பட்ட பதிவேற்றத்திற்குப் பின் செயலியின் கொள்கைப்படி பழைய பிரதிகளை அகற்ற அனுமதி.","सत्यापितारोहणानन्तरं अनुप्रयोगस्य नीत्यनुसारं शोधनम् अनुमन्यन्ताम्।"],
  filesAgain: ["Review Dropbox files again","Dropbox கோப்புகளை மீண்டும் சரிபார்","Dropbox सञ्चिकाः पुनः समीक्षन्ताम्"],
  currentPassword: ["Current backup password","தற்போதைய காப்புப்பிரதிக் கடவுச்சொல்","वर्तमानसञ्चयप्रतिगुप्तशब्दः"],
  checkingPassword: ["Checking password rules…","கடவுச்சொல் விதிகள் சரிபார்க்கப்படுகின்றன…","गुप्तशब्दनियमाः परीक्ष्यन्ते…"],
  passwordAccepted: ["The new password meets the rules.","புதிய கடவுச்சொல் விதிகளைப் பூர்த்தி செய்கிறது.","नूतनगुप्तशब्दः नियमान् पूरयति।"],
  passwordCheckFailed: ["Could not check the password rules. Try again.","கடவுச்சொல் விதிகளைச் சரிபார்க்க முடியவில்லை. மீண்டும் முயலவும்.","गुप्तशब्दनियमान् परीक्षितुं न शक्यते। पुनः प्रयतताम्।"],
  resetWillBackUp: ["Local data will be saved to a verified encrypted recovery backup before any reviewed files are deleted.","சரிபார்த்த கோப்புகளை நீக்குமுன் உள்ளூர் தரவு சரிபார்க்கப்பட்ட மறைகுறியாக்கப்பட்ட மீட்புப் பிரதியில் சேமிக்கப்படும்.","समीक्षितसञ्चिकानां लोपात् पूर्वं स्थानीयदत्तांशाः सत्यापितायां गूढीकृतायां पुनर्प्राप्तिप्रतौ रक्ष्यन्ते।"],
  resetNoNewBackup: ["This review does not require a new recovery backup of the local data.","இந்தச் சரிபார்ப்புக்கு உள்ளூர் தரவின் புதிய மீட்புப் பிரதி தேவையில்லை.","अस्यां समीक्षायां स्थानीयदत्तांशानां नूतना पुनर्प्राप्तिप्रतिः नावश्यकी।"],
  bytes: ["bytes","பைட்டுகள்","बैट्"],
  abandon: ["Abandon pending upload","நிலுவைப் பதிவேற்றத்தைக் கைவிடு","अपूर्णम् आरोहणं त्यजन्तु"],
  abandonWarning: ["This clears the local recovery record for the interrupted upload. Review the remote history first.","தடைப்பட்ட பதிவேற்றத்தின் உள்ளூர் மீட்புப் பதிவு அழிக்கப்படும். முதலில் தொலைதூர வரலாற்றைச் சரிபார்க்கவும்.","अवरुद्धारोहणस्य स्थानीयपुनर्प्राप्तिलेखः अपसार्यते। प्रथमं दूरस्थवृत्तान्तं समीक्षन्ताम्।"],
  "title": [
    "Dropbox Sync",
    "Dropbox காப்புப்பிரதி",
    "Dropbox सञ्चयप्रतिः"
  ],
  "subtitle": [
    "Protect your application data and review available restore points.",
    "செயலியின் தரவைப் பாதுகாத்து, மீட்டெடுக்கக்கூடிய பிரதிகளைப் பார்க்கவும்.",
    "अनुप्रयोगस्य दत्तांशान् रक्षन्तु, पुनर्स्थापनप्रतयः च पश्यन्तु।"
  ],
  "connect": [
    "Connect Dropbox",
    "Dropbox உடன் இணைக்கவும்",
    "Dropbox संयोजयन्तु"
  ],
  "disconnect": [
    "Disconnect",
    "இணைப்பைத் துண்டிக்கவும்",
    "सम्बन्धं विच्छिन्दन्तु"
  ],
  "refresh": [
    "Refresh",
    "புதுப்பிக்கவும்",
    "नवीकुर्वन्तु"
  ],
  "backup": [
    "Create backup",
    "காப்புப்பிரதியை உருவாக்கவும்",
    "सञ्चयप्रतिं रचयन्तु"
  ],
  "sync": [
    "Sync now",
    "இப்போது ஒத்திசைக்கவும்",
    "इदानीं समन्वयन्तु"
  ],
  "history": [
    "Backup history",
    "காப்புப்பிரதி வரலாறு",
    "सञ्चयप्रतिवृत्तान्तः"
  ],
  "empty": [
    "No backups to display.",
    "காண்பிக்கக் காப்புப்பிரதிகள் இல்லை.",
    "प्रदर्शनाय सञ्चयप्रतयः न सन्ति।"
  ],
  "folder": [
    "Backup folder",
    "காப்புப்பிரதிக் கோப்புறை",
    "सञ्चयप्रतिसञ्चिका"
  ],
  "verified": [
    "Last verified backup",
    "கடைசியாகச் சரிபார்த்த காப்புப்பிரதி",
    "अन्तिमा सत्यापिता सञ्चयप्रतिः"
  ],
  "unknown": [
    "No verified backup in this session",
    "இந்த அமர்வில் சரிபார்த்த காப்புப்பிரதி இல்லை",
    "अस्मिन् सत्रे सत्यापिता सञ्चयप्रतिः नास्ति"
  ],
  "cancel": [
    "Cancel",
    "ரத்து செய்யவும்",
    "निरस्यन्तु"
  ],
  "busy": [
    "Working…",
    "செயல்படுகிறது…",
    "कार्यं प्रचलति…"
  ],
  "password": [
    "Backup password",
    "காப்புப்பிரதிக் கடவுச்சொல்",
    "सञ्चयप्रतिगुप्तशब्दः"
  ],
  "show": [
    "Show password",
    "கடவுச்சொல்லைக் காட்டவும்",
    "गुप्तशब्दं दर्शयन्तु"
  ],
  "hide": [
    "Hide password",
    "கடவுச்சொல்லை மறைக்கவும்",
    "गुप्तशब्दं गोपयन्तु"
  ],
  "preview": [
    "Preview restore",
    "மீட்டெடுப்பை முன்னோட்டமிடவும்",
    "पुनर्स्थापनस्य पूर्वदृश्यम्"
  ],
  "replace": [
    "Replace local data",
    "உள்ளூர்த் தரவை மாற்றவும்",
    "स्थानीयदत्तांशान् प्रतिस्थापयन्तु"
  ],
  "merge": [
    "Merge data",
    "தரவை ஒன்றிணைக்கவும்",
    "दत्तांशान् संयोजयन्तु"
  ],
  "warning": [
    "Restore changes the application’s local data. Review this backup before confirming.",
    "மீட்டெடுத்தால் செயலியின் உள்ளூர்த் தரவு மாறும். உறுதிப்படுத்துமுன் பிரதியைச் சரிபார்க்கவும்.",
    "पुनर्स्थापनेन स्थानीयदत्तांशाः परिवर्तन्ते। पुष्टेः पूर्वं प्रतिं परीक्षन्ताम्।"
  ],
  "closed": [
    "Browser backups run while the app is open.",
    "செயலி திறந்திருக்கும் போது உலாவி காப்புப்பிரதி இயங்கும்.",
    "अनुप्रयोगे उद्घाटिते एव जालविचरके सञ्चयनं प्रचलति।"
  ],
  "configuration": [
    "Dropbox Sync needs configuration. Check the app key, redirect, or Android plugin registration.",
    "செயலிச் சாவி, திருப்பிவிடும் முகவரி அல்லது Android நீட்சிப் பதிவைச் சரிபார்க்கவும்.",
    "अनुप्रयोगकुञ्चिकां, पुनर्निर्देशनं वा Android पञ्जीकरणं परीक्षन्ताम्।"
  ],
  "disconnected": [
    "Connect or reconnect Dropbox to continue.",
    "தொடர Dropbox உடன் இணைக்கவும் அல்லது மீண்டும் இணைக்கவும்.",
    "अग्रे गन्तुं Dropbox पुनः संयोजयन्तु।"
  ],
  "provider": [
    "The operation could not be verified. Refresh before retrying.",
    "செயலைச் சரிபார்க்க முடியவில்லை. மீண்டும் முயலுமுன் புதுப்பிக்கவும்.",
    "कार्यं सत्यापयितुं न शक्यते। पुनः प्रयत्नात् पूर्वं नवीकुर्वन्तु।"
  ],
  "conflict": [
    "The remote backup needs review. Preview it or confirm a separate local backup.",
    "தொலைவிலுள்ள பிரதியைச் சரிபார்க்கவும் அல்லது தனி உள்ளூர்ப் பிரதியை உறுதிப்படுத்தவும்.",
    "दूरस्थप्रतिं परीक्षन्ताम् अथवा पृथक् स्थानीयप्रतिं पुष्टयन्तु।"
  ],
  "localChanged": [
    "Local data changed. Review again before continuing.",
    "உள்ளூர்த் தரவு மாறியது. தொடருமுன் மீண்டும் சரிபார்க்கவும்.",
    "स्थानीयदत्तांशाः परिवर्तिताः। पुनः परीक्षन्ताम्।"
  ],
  "wrong": [
    "The password is incorrect or the backup could not be authenticated.",
    "கடவுச்சொல் தவறானது அல்லது பிரதியைச் சரிபார்க்க முடியவில்லை.",
    "गुप्तशब्दः अशुद्धः अथवा सञ्चयप्रतिः अप्रमाणिता।"
  ],
  "required": [
    "Enter the backup password.",
    "காப்புப்பிரதிக் கடவுச்சொல்லை உள்ளிடவும்.",
    "सञ्चयप्रतिगुप्तशब्दं लिखन्तु।"
  ],
  "policy": [
    "Choose a password that meets the configured rules.",
    "விதிகளுக்கு ஏற்ற கடவுச்சொல்லைத் தேர்ந்தெடுக்கவும்.",
    "नियमानुसारं गुप्तशब्दं चिन्वन्तु।"
  ],
  "tooLarge": [
    "The backup exceeds the configured size limit.",
    "காப்புப்பிரதி அளவு வரம்பை மீறுகிறது.",
    "सञ्चयप्रतिः आकारमर्यादाम् अतिक्रामति।"
  ],
  "unsupported": [
    "This action is unavailable on this platform.",
    "இந்தத் தளத்தில் இச்செயல் கிடைக்காது.",
    "अस्मिन् मञ्चे इदं कार्यं न उपलब्धम्।"
  ],
  "cancelled": [
    "The operation was cancelled.",
    "செயல் ரத்து செய்யப்பட்டது.",
    "कार्यं निरस्तम्।"
  ],
  "keep": [
    "Review separate backup",
    "தனிக் காப்புப்பிரதியைச் சரிபார்க்கவும்",
    "पृथक् सञ्चयप्रतिं परीक्षन्ताम्"
  ],
  "keepHelp": [
    "The existing remote backup will be kept. Confirm to create a separate backup of local data.",
    "தொலைவிலுள்ள பிரதி வைக்கப்படும். உள்ளூர்த் தரவுக்குத் தனிப் பிரதியை உருவாக்க உறுதிப்படுத்தவும்.",
    "पूर्वा दूरस्थप्रतिः रक्ष्यते। पृथक् स्थानीयप्रतिं रचयितुं पुष्टयन्तु।"
  ],
  "rotate": [
    "Change backup password",
    "காப்புப்பிரதிக் கடவுச்சொல்லை மாற்றவும்",
    "सञ्चयप्रतिगुप्तशब्दं परिवर्तयन्तु"
  ],
  "next": [
    "New password",
    "புதிய கடவுச்சொல்",
    "नवीनगुप्तशब्दः"
  ],
  "confirm": [
    "Confirm new password",
    "புதிய கடவுச்சொல்லை உறுதிப்படுத்தவும்",
    "नवीनगुप्तशब्दं पुष्टयन्तु"
  ],
  "rotationHelp": [
    "The previous backup keeps its original password.",
    "முந்தைய பிரதிக்கு அதன் பழைய கடவுச்சொல் தேவைப்படும்.",
    "पूर्वप्रतौ पूर्वगुप्तशब्दः एव आवश्यकः।"
  ],
  "length": [
    "Length",
    "நீளம்",
    "दैर्घ्यम्"
  ],
  "uppercase": [
    "Uppercase letter",
    "பெரிய எழுத்து",
    "बृहदक्षरम्"
  ],
  "lowercase": [
    "Lowercase letter",
    "சிறிய எழுத்து",
    "लघ्वक्षरम्"
  ],
  "number": [
    "Number",
    "எண்",
    "सङ्ख्या"
  ],
  "special": [
    "Special character",
    "சிறப்புக் குறி",
    "विशेषचिह्नम्"
  ],
  "weak": [
    "Avoid common words",
    "பொதுவான சொற்களைத் தவிர்க்கவும்",
    "सामान्यशब्दान् वर्जयन्तु"
  ]
} as const;

export type SyncMessage = keyof typeof syncMessages;
export type SyncLanguage = 'en' | 'ta' | 'sa';

export const errorKeys: Record<SyncErrorCode, SyncMessage> = {
  permission: 'permissionError',
  configuration: 'configuration', disconnected: 'disconnected', authorization: 'disconnected',
  'authorization-cancelled': 'cancelled', network: 'provider', 'rate-limited': 'waitingRetry', provider: 'provider', 'too-large': 'tooLarge',
  'invalid-backup': 'wrong', 'unsupported-encryption': 'unsupported', 'password-required': 'required',
  'password-policy': 'policy', 'wrong-password': 'wrong', conflict: 'conflict', 'local-changed': 'localChanged',
  cancelled: 'cancelled', busy: 'busy', 'unsupported-platform': 'unsupported',
  'pending-upload': 'abandonWarning',
};
