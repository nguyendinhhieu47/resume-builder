package app

import "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"

// confirmed stands for users who have confirmed their address.
var confirmed domain.EmailConfirmation = &stubConfirmation{}
