package mail

import "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"

type codeText struct{ subject, title, body string }

type noticeText struct{ subject, title, body, notYou string }

// resetText is for a reset email with a button. The subject and title are the ones of codes.
type resetText struct {
	body, button string
	orCode       string
	validFor     string // %d: minutes
}

// texts is everything identity's emails say in one language.
type texts struct {
	lang        string
	validFor    string // %d: minutes
	ignore      string
	ignoreReset string
	support     string // %s: support address
	footer      string // the line at the bottom of the site
	codes       map[domain.ChallengePurpose]codeText
	reset       resetText
	notices     map[domain.NoticeKind]noticeText
}

// textsFor falls back to English for a locale there is no text for.
func textsFor(locale string) texts {
	if t, ok := messages[locale]; ok {
		return t
	}
	return messages["en"]
}

var messages = map[string]texts{
	"vi": {
		lang:        "vi",
		validFor:    "Mã dùng được trong %d phút.",
		ignore:      "Nếu bạn không yêu cầu mã này, cứ bỏ qua email. Nhân viên EzCV không bao giờ hỏi bạn mã này.",
		ignoreReset: "Nếu bạn không yêu cầu, cứ bỏ qua email, mật khẩu của bạn vẫn như cũ. Nhân viên EzCV không bao giờ hỏi bạn mã này.",
		support:     "Cần giúp, bạn viết cho chúng mình qua %s.",
		footer:      "EzCV · Trình tạo CV chuẩn ATS",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"Mã xác nhận email EzCV", "Xác nhận email của bạn", "Bạn nhập mã này để xác nhận email trên EzCV nhé:"},
			domain.PurposeChangeEmail:   {"Mã xác nhận email mới trên EzCV", "Xác nhận email mới", "Bạn nhập mã dưới đây để dùng địa chỉ này làm email mới trên EzCV nhé:"},
			domain.PurposeResetPassword: {"Đặt lại mật khẩu EzCV", "Đặt lại mật khẩu", "Bạn nhập mã này để đặt mật khẩu mới cho EzCV nhé:"},
		},
		reset: resetText{
			body:     "Bạn bấm nút này để đặt mật khẩu mới cho EzCV nhé:",
			button:   "Đặt mật khẩu mới",
			orCode:   "Hoặc nhập mã này ở trang Quên mật khẩu:",
			validFor: "Nút và mã dùng được trong %d phút, và chỉ một lần.",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"Mật khẩu EzCV của bạn đã được đổi", "Mật khẩu đã được đổi", "Mật khẩu tài khoản EzCV của bạn vừa được đổi.", "Nếu không phải bạn đổi, hãy bấm “Quên mật khẩu” ở trang đăng nhập để đặt mật khẩu mới ngay."},
			domain.NoticeEmailChanged:    {"Email tài khoản EzCV đã đổi", "Email đã được đổi", "Tài khoản EzCV của bạn đã chuyển sang một địa chỉ email khác.", "Nếu không phải bạn đổi thì có người biết mật khẩu của bạn. Nếu bạn dùng mật khẩu đó ở nơi khác, hãy đổi ngay."},
			domain.NoticeAccountDeleted:  {"Tài khoản EzCV của bạn đã được xóa", "Tài khoản đã được xóa", "Tài khoản EzCV của bạn cùng toàn bộ CV và thư xin việc đã được xóa.", "Nếu không phải bạn xóa thì có người biết mật khẩu của bạn. Nếu bạn dùng mật khẩu đó ở nơi khác, hãy đổi ngay."},
		},
	},
	"en": {
		lang:        "en",
		validFor:    "The code works for %d minutes.",
		ignore:      "If you did not ask for this, just ignore this email. Nobody from EzCV will ever ask you for this code.",
		ignoreReset: "If you did not ask for this, just ignore this email; your password stays the same. Nobody from EzCV will ever ask you for this code.",
		support:     "Need help? Write to us at %s.",
		footer:      "EzCV · ATS CV Builder",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"Your EzCV email confirmation code", "Confirm your email", "Enter this code to confirm your email on EzCV:"},
			domain.PurposeChangeEmail:   {"Confirm your new EzCV email", "Confirm your new email", "Enter this code to use this address as your new EzCV email:"},
			domain.PurposeResetPassword: {"Reset your EzCV password", "Reset your password", "Enter this code to set a new EzCV password:"},
		},
		reset: resetText{
			body:     "Press this button to set a new EzCV password:",
			button:   "Set new password",
			orCode:   "Or enter this code on the “Forgot password” page:",
			validFor: "The button and the code work for %d minutes, and only once.",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"Your EzCV password was changed", "Your password was changed", "The password of your EzCV account was just changed.", "If this was not you, choose “Forgot password” on the sign-in page and set a new one now."},
			domain.NoticeEmailChanged:    {"Your EzCV email was changed", "Your email was changed", "Your EzCV account now uses a different email address.", "If this was not you, someone knows your password. If you use it anywhere else, change it there now."},
			domain.NoticeAccountDeleted:  {"Your EzCV account was deleted", "Your account was deleted", "Your EzCV account, with all its CVs and cover letters, has been deleted.", "If this was not you, someone knows your password. If you use it anywhere else, change it there now."},
		},
	},
	"zh-CN": {
		lang:        "zh-CN",
		validFor:    "验证码 %d 分钟内有效。",
		ignore:      "如果这不是您本人的操作，请忽略本邮件。EzCV 的任何人都不会向您索要验证码。",
		ignoreReset: "如果这不是您本人的操作，请忽略本邮件，您的密码不会改变。EzCV 的任何人都不会向您索要验证码。",
		support:     "需要帮助？请发邮件至 %s 联系我们。",
		footer:      "EzCV · ATS 简历构建器",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 邮箱验证码", "验证邮箱", "请输入此验证码，确认您在 EzCV 的邮箱："},
			domain.PurposeChangeEmail:   {"确认您的 EzCV 新邮箱", "确认新邮箱", "请输入此验证码，将此地址设为您的 EzCV 新邮箱："},
			domain.PurposeResetPassword: {"重置您的 EzCV 密码", "重置密码", "请输入此验证码，设置新的 EzCV 密码："},
		},
		reset: resetText{
			body:     "请点击此按钮，设置新的 EzCV 密码：",
			button:   "设置新密码",
			orCode:   "或在“忘记密码”页面输入此验证码：",
			validFor: "按钮和验证码 %d 分钟内有效，且只能使用一次。",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"您的 EzCV 密码已修改", "密码已修改", "您的 EzCV 账号密码刚刚被修改。", "如果不是您本人操作，请立即在登录页面点击“忘记密码”设置新密码。"},
			domain.NoticeEmailChanged:    {"您的 EzCV 邮箱已更改", "邮箱已更改", "您的 EzCV 账号已改用另一个邮箱地址。", "如果不是您本人操作，说明有人知道您的密码。如果您在其他地方也用这个密码，请立即修改。"},
			domain.NoticeAccountDeleted:  {"您的 EzCV 账号已删除", "账号已删除", "您的 EzCV 账号及其中的所有简历和求职信已被删除。", "如果不是您本人操作，说明有人知道您的密码。如果您在其他地方也用这个密码，请立即修改。"},
		},
	},
	"zh-TW": {
		lang:        "zh-TW",
		validFor:    "驗證碼 %d 分鐘內有效。",
		ignore:      "如果這不是您本人的操作，請忽略本郵件。EzCV 的任何人都不會向您索取驗證碼。",
		ignoreReset: "如果這不是您本人的操作，請忽略本郵件，您的密碼不會變更。EzCV 的任何人都不會向您索取驗證碼。",
		support:     "需要協助嗎？請寄信至 %s 與我們聯絡。",
		footer:      "EzCV · ATS 履歷編輯器",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 電子郵件驗證碼", "驗證電子郵件", "請輸入此驗證碼，確認您在 EzCV 的電子郵件："},
			domain.PurposeChangeEmail:   {"確認您的 EzCV 新電子郵件", "確認新電子郵件", "請輸入此驗證碼，將這個地址設為您的 EzCV 新電子郵件："},
			domain.PurposeResetPassword: {"重設您的 EzCV 密碼", "重設密碼", "請輸入此驗證碼，設定新的 EzCV 密碼："},
		},
		reset: resetText{
			body:     "請點選此按鈕，設定新的 EzCV 密碼：",
			button:   "設定新密碼",
			orCode:   "或在「忘記密碼」頁面輸入此驗證碼：",
			validFor: "按鈕和驗證碼 %d 分鐘內有效，且只能使用一次。",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"您的 EzCV 密碼已變更", "密碼已變更", "您的 EzCV 帳號密碼剛剛已變更。", "如果不是您本人操作，請立即在登入頁面點選「忘記密碼」設定新密碼。"},
			domain.NoticeEmailChanged:    {"您的 EzCV 電子郵件已變更", "電子郵件已變更", "您的 EzCV 帳號已改用另一個電子郵件地址。", "如果不是您本人操作，表示有人知道您的密碼。如果您在其他地方也使用這組密碼，請立即變更。"},
			domain.NoticeAccountDeleted:  {"您的 EzCV 帳號已刪除", "帳號已刪除", "您的 EzCV 帳號及其中所有履歷和求職信已刪除。", "如果不是您本人操作，表示有人知道您的密碼。如果您在其他地方也使用這組密碼，請立即變更。"},
		},
	},
	"ja": {
		lang:        "ja",
		validFor:    "コードの有効期限は%d分です。",
		ignore:      "お心当たりがない場合は、このメールは無視してください。EzCV の担当者がコードをお尋ねすることはありません。",
		ignoreReset: "お心当たりがない場合は、このメールは無視してください。パスワードは変わりません。EzCV の担当者がコードをお尋ねすることはありません。",
		support:     "お困りの場合は %s までご連絡ください。",
		footer:      "EzCV · ATS 履歴書ビルダー",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV メール確認コード", "メールアドレスの確認", "EzCV のメールアドレスを確認するには、次のコードを入力してください。"},
			domain.PurposeChangeEmail:   {"EzCV の新しいメールアドレスの確認", "新しいメールアドレスの確認", "このアドレスを EzCV の新しいメールアドレスにするには、次のコードを入力してください。"},
			domain.PurposeResetPassword: {"EzCV パスワードの再設定", "パスワードの再設定", "EzCV の新しいパスワードを設定するには、次のコードを入力してください。"},
		},
		reset: resetText{
			body:     "EzCV の新しいパスワードを設定するには、次のボタンを押してください。",
			button:   "新しいパスワードを設定",
			orCode:   "または、「パスワードをお忘れですか」のページで次のコードを入力してください。",
			validFor: "ボタンとコードの有効期限は%d分で、使えるのは1回だけです。",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"EzCV のパスワードが変更されました", "パスワードが変更されました", "EzCV アカウントのパスワードが変更されました。", "お心当たりがない場合は、ログイン画面の「パスワードをお忘れですか」から、すぐに新しいパスワードを設定してください。"},
			domain.NoticeEmailChanged:    {"EzCV のメールアドレスが変更されました", "メールアドレスが変更されました", "EzCV アカウントのメールアドレスが別のアドレスに変更されました。", "お心当たりがない場合は、誰かがあなたのパスワードを知っています。同じパスワードをほかでも使っている場合は、すぐに変更してください。"},
			domain.NoticeAccountDeleted:  {"EzCV のアカウントが削除されました", "アカウントが削除されました", "EzCV アカウントと、すべての履歴書・カバーレターが削除されました。", "お心当たりがない場合は、誰かがあなたのパスワードを知っています。同じパスワードをほかでも使っている場合は、すぐに変更してください。"},
		},
	},
	"ko": {
		lang:        "ko",
		validFor:    "코드는 %d분 동안 사용할 수 있습니다.",
		ignore:      "직접 요청하지 않았다면 이 메일은 무시하세요. EzCV의 누구도 이 코드를 묻지 않습니다.",
		ignoreReset: "직접 요청하지 않았다면 이 메일은 무시하세요. 비밀번호는 그대로 유지됩니다. EzCV의 누구도 이 코드를 묻지 않습니다.",
		support:     "도움이 필요하면 %s 주소로 문의해 주세요.",
		footer:      "EzCV · ATS 이력서 빌더",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 이메일 확인 코드", "이메일 확인", "EzCV 이메일을 확인하려면 아래 코드를 입력하세요."},
			domain.PurposeChangeEmail:   {"EzCV 새 이메일 확인", "새 이메일 확인", "이 주소를 EzCV의 새 이메일로 사용하려면 아래 코드를 입력하세요."},
			domain.PurposeResetPassword: {"EzCV 비밀번호 재설정", "비밀번호 재설정", "EzCV의 새 비밀번호를 설정하려면 아래 코드를 입력하세요."},
		},
		reset: resetText{
			body:     "EzCV의 새 비밀번호를 설정하려면 아래 버튼을 누르세요.",
			button:   "새 비밀번호 설정",
			orCode:   "또는 ‘비밀번호 찾기’ 화면에서 아래 코드를 입력하세요.",
			validFor: "버튼과 코드는 %d분 동안 한 번만 사용할 수 있습니다.",
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"EzCV 비밀번호가 변경되었습니다", "비밀번호가 변경되었습니다", "EzCV 계정의 비밀번호가 방금 변경되었습니다.", "직접 변경하지 않았다면 로그인 화면의 ‘비밀번호 찾기’에서 바로 새 비밀번호를 설정하세요."},
			domain.NoticeEmailChanged:    {"EzCV 이메일이 변경되었습니다", "이메일이 변경되었습니다", "EzCV 계정의 이메일 주소가 다른 주소로 변경되었습니다.", "직접 변경하지 않았다면 누군가 비밀번호를 알고 있는 것입니다. 같은 비밀번호를 다른 곳에서도 쓴다면 바로 바꾸세요."},
			domain.NoticeAccountDeleted:  {"EzCV 계정이 삭제되었습니다", "계정이 삭제되었습니다", "EzCV 계정과 모든 이력서 및 자기소개서가 삭제되었습니다.", "직접 삭제하지 않았다면 누군가 비밀번호를 알고 있는 것입니다. 같은 비밀번호를 다른 곳에서도 쓴다면 바로 바꾸세요."},
		},
	},
}
