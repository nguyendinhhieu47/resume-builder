package mail

import "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"

type codeText struct{ subject, body string }

type noticeText struct{ subject, body, notYou string }

// texts is everything identity's emails say in one language.
type texts struct {
	lang        string
	validFor    string // %d: minutes
	ignore      string
	ignoreReset string
	support     string // %s: support address
	codes       map[domain.ChallengePurpose]codeText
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
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"Mã xác nhận email EzCV", "Bạn nhập mã này để xác nhận email trên EzCV nhé:"},
			domain.PurposeChangeEmail:   {"Mã xác nhận email mới trên EzCV", "Bạn nhập mã dưới đây để dùng địa chỉ này làm email mới trên EzCV nhé:"},
			domain.PurposeResetPassword: {"Mã đặt lại mật khẩu EzCV", "Bạn nhập mã này để đặt mật khẩu mới cho EzCV nhé:"},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"Mật khẩu EzCV của bạn đã được đổi", "Mật khẩu tài khoản EzCV của bạn vừa được đổi.", "Nếu không phải bạn đổi, hãy bấm “Quên mật khẩu” ở trang đăng nhập để đặt mật khẩu mới ngay."},
			domain.NoticeEmailChanged:    {"Email tài khoản EzCV đã đổi", "Tài khoản EzCV của bạn đã chuyển sang một địa chỉ email khác.", "Nếu không phải bạn đổi thì có người biết mật khẩu của bạn. Nếu bạn dùng mật khẩu đó ở nơi khác, hãy đổi ngay."},
			domain.NoticeAccountDeleted:  {"Tài khoản EzCV của bạn đã được xóa", "Tài khoản EzCV của bạn cùng toàn bộ CV và thư xin việc đã được xóa.", "Nếu không phải bạn xóa thì có người biết mật khẩu của bạn. Nếu bạn dùng mật khẩu đó ở nơi khác, hãy đổi ngay."},
		},
	},
	"en": {
		lang:        "en",
		validFor:    "The code works for %d minutes.",
		ignore:      "If you did not ask for this, just ignore this email. Nobody from EzCV will ever ask you for this code.",
		ignoreReset: "If you did not ask for this, just ignore this email; your password stays the same. Nobody from EzCV will ever ask you for this code.",
		support:     "Need help? Write to us at %s.",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"Your EzCV email confirmation code", "Enter this code to confirm your email on EzCV:"},
			domain.PurposeChangeEmail:   {"Confirm your new EzCV email", "Enter this code to use this address as your new EzCV email:"},
			domain.PurposeResetPassword: {"Your EzCV password reset code", "Enter this code to set a new EzCV password:"},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"Your EzCV password was changed", "The password of your EzCV account was just changed.", "If this was not you, choose “Forgot password” on the sign-in page and set a new one now."},
			domain.NoticeEmailChanged:    {"Your EzCV email was changed", "Your EzCV account now uses a different email address.", "If this was not you, someone knows your password. If you use it anywhere else, change it there now."},
			domain.NoticeAccountDeleted:  {"Your EzCV account was deleted", "Your EzCV account, with all its CVs and cover letters, has been deleted.", "If this was not you, someone knows your password. If you use it anywhere else, change it there now."},
		},
	},
	"zh-CN": {
		lang:        "zh-CN",
		validFor:    "验证码 %d 分钟内有效。",
		ignore:      "如果这不是您本人的操作，请忽略本邮件。EzCV 的任何人都不会向您索要验证码。",
		ignoreReset: "如果这不是您本人的操作，请忽略本邮件，您的密码不会改变。EzCV 的任何人都不会向您索要验证码。",
		support:     "需要帮助？请发邮件至 %s 联系我们。",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 邮箱验证码", "请输入此验证码，确认您在 EzCV 的邮箱："},
			domain.PurposeChangeEmail:   {"确认您的 EzCV 新邮箱", "请输入此验证码，将此地址设为您的 EzCV 新邮箱："},
			domain.PurposeResetPassword: {"EzCV 重置密码验证码", "请输入此验证码，设置新的 EzCV 密码："},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"您的 EzCV 密码已修改", "您的 EzCV 账号密码刚刚被修改。", "如果不是您本人操作，请立即在登录页面点击“忘记密码”设置新密码。"},
			domain.NoticeEmailChanged:    {"您的 EzCV 邮箱已更改", "您的 EzCV 账号已改用另一个邮箱地址。", "如果不是您本人操作，说明有人知道您的密码。如果您在其他地方也用这个密码，请立即修改。"},
			domain.NoticeAccountDeleted:  {"您的 EzCV 账号已删除", "您的 EzCV 账号及其中的所有简历和求职信已被删除。", "如果不是您本人操作，说明有人知道您的密码。如果您在其他地方也用这个密码，请立即修改。"},
		},
	},
	"zh-TW": {
		lang:        "zh-TW",
		validFor:    "驗證碼 %d 分鐘內有效。",
		ignore:      "如果這不是您本人的操作，請忽略本郵件。EzCV 的任何人都不會向您索取驗證碼。",
		ignoreReset: "如果這不是您本人的操作，請忽略本郵件，您的密碼不會變更。EzCV 的任何人都不會向您索取驗證碼。",
		support:     "需要協助嗎？請寄信至 %s 與我們聯絡。",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 電子郵件驗證碼", "請輸入此驗證碼，確認您在 EzCV 的電子郵件："},
			domain.PurposeChangeEmail:   {"確認您的 EzCV 新電子郵件", "請輸入此驗證碼，將這個地址設為您的 EzCV 新電子郵件："},
			domain.PurposeResetPassword: {"EzCV 重設密碼驗證碼", "請輸入此驗證碼，設定新的 EzCV 密碼："},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"您的 EzCV 密碼已變更", "您的 EzCV 帳號密碼剛剛已變更。", "如果不是您本人操作，請立即在登入頁面點選「忘記密碼」設定新密碼。"},
			domain.NoticeEmailChanged:    {"您的 EzCV 電子郵件已變更", "您的 EzCV 帳號已改用另一個電子郵件地址。", "如果不是您本人操作，表示有人知道您的密碼。如果您在其他地方也使用這組密碼，請立即變更。"},
			domain.NoticeAccountDeleted:  {"您的 EzCV 帳號已刪除", "您的 EzCV 帳號及其中所有履歷和求職信已刪除。", "如果不是您本人操作，表示有人知道您的密碼。如果您在其他地方也使用這組密碼，請立即變更。"},
		},
	},
	"ja": {
		lang:        "ja",
		validFor:    "コードの有効期限は%d分です。",
		ignore:      "お心当たりがない場合は、このメールは無視してください。EzCV の担当者がコードをお尋ねすることはありません。",
		ignoreReset: "お心当たりがない場合は、このメールは無視してください。パスワードは変わりません。EzCV の担当者がコードをお尋ねすることはありません。",
		support:     "お困りの場合は %s までご連絡ください。",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV メール確認コード", "EzCV のメールアドレスを確認するには、次のコードを入力してください。"},
			domain.PurposeChangeEmail:   {"EzCV の新しいメールアドレスの確認", "このアドレスを EzCV の新しいメールアドレスにするには、次のコードを入力してください。"},
			domain.PurposeResetPassword: {"EzCV パスワード再設定コード", "EzCV の新しいパスワードを設定するには、次のコードを入力してください。"},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"EzCV のパスワードが変更されました", "EzCV アカウントのパスワードが変更されました。", "お心当たりがない場合は、ログイン画面の「パスワードをお忘れですか」から、すぐに新しいパスワードを設定してください。"},
			domain.NoticeEmailChanged:    {"EzCV のメールアドレスが変更されました", "EzCV アカウントのメールアドレスが別のアドレスに変更されました。", "お心当たりがない場合は、誰かがあなたのパスワードを知っています。同じパスワードをほかでも使っている場合は、すぐに変更してください。"},
			domain.NoticeAccountDeleted:  {"EzCV のアカウントが削除されました", "EzCV アカウントと、すべての履歴書・カバーレターが削除されました。", "お心当たりがない場合は、誰かがあなたのパスワードを知っています。同じパスワードをほかでも使っている場合は、すぐに変更してください。"},
		},
	},
	"ko": {
		lang:        "ko",
		validFor:    "코드는 %d분 동안 사용할 수 있습니다.",
		ignore:      "직접 요청하지 않았다면 이 메일은 무시하세요. EzCV의 누구도 이 코드를 묻지 않습니다.",
		ignoreReset: "직접 요청하지 않았다면 이 메일은 무시하세요. 비밀번호는 그대로 유지됩니다. EzCV의 누구도 이 코드를 묻지 않습니다.",
		support:     "도움이 필요하면 %s 주소로 문의해 주세요.",
		codes: map[domain.ChallengePurpose]codeText{
			domain.PurposeVerifyEmail:   {"EzCV 이메일 확인 코드", "EzCV 이메일을 확인하려면 아래 코드를 입력하세요."},
			domain.PurposeChangeEmail:   {"EzCV 새 이메일 확인", "이 주소를 EzCV의 새 이메일로 사용하려면 아래 코드를 입력하세요."},
			domain.PurposeResetPassword: {"EzCV 비밀번호 재설정 코드", "EzCV의 새 비밀번호를 설정하려면 아래 코드를 입력하세요."},
		},
		notices: map[domain.NoticeKind]noticeText{
			domain.NoticePasswordChanged: {"EzCV 비밀번호가 변경되었습니다", "EzCV 계정의 비밀번호가 방금 변경되었습니다.", "직접 변경하지 않았다면 로그인 화면의 ‘비밀번호 찾기’에서 바로 새 비밀번호를 설정하세요."},
			domain.NoticeEmailChanged:    {"EzCV 이메일이 변경되었습니다", "EzCV 계정의 이메일 주소가 다른 주소로 변경되었습니다.", "직접 변경하지 않았다면 누군가 비밀번호를 알고 있는 것입니다. 같은 비밀번호를 다른 곳에서도 쓴다면 바로 바꾸세요."},
			domain.NoticeAccountDeleted:  {"EzCV 계정이 삭제되었습니다", "EzCV 계정과 모든 이력서 및 자기소개서가 삭제되었습니다.", "직접 삭제하지 않았다면 누군가 비밀번호를 알고 있는 것입니다. 같은 비밀번호를 다른 곳에서도 쓴다면 바로 바꾸세요."},
		},
	},
}
