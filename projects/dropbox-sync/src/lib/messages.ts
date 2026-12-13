import { SyncErrorCode } from './contracts';

export const syncMessages = {
  "title": [
    "Dropbox backup",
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
  configuration: 'configuration', disconnected: 'disconnected', authorization: 'disconnected',
  'authorization-cancelled': 'cancelled', network: 'provider', provider: 'provider', 'too-large': 'tooLarge',
  'invalid-backup': 'wrong', 'unsupported-encryption': 'unsupported', 'password-required': 'required',
  'password-policy': 'policy', 'wrong-password': 'wrong', conflict: 'conflict', 'local-changed': 'localChanged',
  cancelled: 'cancelled', busy: 'busy', 'unsupported-platform': 'unsupported',
};
