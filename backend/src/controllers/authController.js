import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import {
  generateRandomToken,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { env } from '../config/env.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { deleteStoredFile, uploadFileBuffer } from '../services/uploadService.js';
import { logActivity } from '../services/activityService.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
  secure: env.nodeEnv === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const issueTokensForUser = async (user, userAgent = '') => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  user.refreshTokens = (user.refreshTokens || [])
    .filter((t) => t.expiresAt > new Date())
    .slice(-4);
  user.refreshTokens.push({ tokenHash, expiresAt, userAgent });
  user.lastSeen = new Date();
  await user.save();

  return { accessToken, refreshToken };
};

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, jobTitle, department } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const userCount = await User.countDocuments();
  const role = userCount === 0 ? 'Super Admin' : 'Team Member';

  const user = await User.create({
    name,
    email,
    password,
    role,
    jobTitle: jobTitle || '',
    department: department || '',
  });

  const { accessToken, refreshToken } = await issueTokensForUser(
    user,
    req.get('user-agent') || ''
  );

  await logActivity({
    actor: user._id,
    action: 'user_registered',
    entityType: 'User',
    entityId: user._id,
    summary: `${user.name} created an account`,
  });

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully',
    data: {
      user: user.toPublicJSON(),
      accessToken,
      refreshToken,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password');
  }

  user.isOnline = true;
  const { accessToken, refreshToken } = await issueTokensForUser(
    user,
    req.get('user-agent') || ''
  );

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

  return sendSuccess(res, {
    message: 'Login successful',
    data: {
      user: user.toPublicJSON(),
      accessToken,
      refreshToken,
    },
  });
});

export const refreshSession = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!incomingToken) {
    throw new ApiError(401, 'Refresh token is required');
  }

  const decoded = verifyRefreshToken(incomingToken);
  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new ApiError(401, 'User account not found');
  }

  const incomingHash = hashToken(incomingToken);
  const matched = (user.refreshTokens || []).find(
    (entry) => entry.tokenHash === incomingHash && entry.expiresAt > new Date()
  );

  if (!matched) {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  // Rotate token
  user.refreshTokens = user.refreshTokens.filter((entry) => entry.tokenHash !== incomingHash);
  const { accessToken, refreshToken } = await issueTokensForUser(
    user,
    req.get('user-agent') || ''
  );

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

  return sendSuccess(res, {
    message: 'Session refreshed',
    data: {
      user: user.toPublicJSON(),
      accessToken,
      refreshToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
  if (req.user) {
    const update = { isOnline: false, lastSeen: new Date() };
    if (incomingToken) {
      await User.findByIdAndUpdate(req.user._id, {
        ...update,
        $pull: { refreshTokens: { tokenHash: hashToken(incomingToken) } },
      });
    } else {
      await User.findByIdAndUpdate(req.user._id, update);
    }
  }

  res.clearCookie('refreshToken', REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // Always return uniform message to prevent email enumeration
  if (!user) {
    return sendSuccess(res, {
      message: 'If an account with that email exists, a reset link has been sent',
    });
  }

  const rawToken = generateRandomToken(32);
  user.resetPasswordToken = hashToken(rawToken);
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const clientBase = env.clientUrls[0] || 'http://localhost:5173';
  const resetUrl = `${clientBase}/reset-password?token=${rawToken}`;
  await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });

  return sendSuccess(res, {
    message: 'If an account with that email exists, a reset link has been sent',
    data: env.nodeEnv === 'test' ? { resetToken: rawToken } : null,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    resetPasswordToken: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordToken +resetPasswordExpires +password');

  if (!user) {
    throw new ApiError(400, 'Reset token is invalid or has expired');
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.refreshTokens = [];
  await user.save();

  return sendSuccess(res, { message: 'Password has been reset successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Profile loaded',
    data: { user: req.user.toPublicJSON() },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const allowedFields = [
    'name',
    'bio',
    'jobTitle',
    'department',
    'phone',
    'themePreference',
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      req.user[field] = req.body[field];
    }
  }

  if (req.body.notificationPreferences) {
    req.user.notificationPreferences = {
      ...(req.user.notificationPreferences?.toObject?.() || req.user.notificationPreferences),
      ...req.body.notificationPreferences,
    };
  }

  await req.user.save();

  return sendSuccess(res, {
    message: 'Profile updated successfully',
    data: { user: req.user.toPublicJSON() },
  });
});

export const uploadProfileAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select an image file to upload');
  }

  if (req.user.avatar?.publicId) {
    await deleteStoredFile({
      storageProvider: 'cloudinary',
      publicId: req.user.avatar.publicId,
      mimeType: 'image/png',
    });
  }

  const uploaded = await uploadFileBuffer(req.file, 'teamspace/avatars');
  req.user.avatar = {
    url: uploaded.url,
    publicId: uploaded.publicId,
  };
  await req.user.save();

  return sendSuccess(res, {
    message: 'Profile avatar updated',
    data: { user: req.user.toPublicJSON() },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.password = newPassword;
  await user.save();

  return sendSuccess(res, { message: 'Password updated successfully' });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, { sortBy: 'name' });
  const filter = { isActive: true };

  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { email: { $regex: req.query.search, $options: 'i' } },
    ];
  }
  if (req.query.role) {
    filter.role = req.query.role;
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name email role avatar jobTitle department isOnline lastSeen createdAt')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Users retrieved',
    data: users,
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (id === req.user._id.toString() && req.body.role && req.body.role !== req.user.role) {
    throw new ApiError(400, 'You cannot change your own role');
  }

  const target = await User.findById(id);
  if (!target) {
    throw new ApiError(404, 'User not found');
  }

  if (req.body.role) target.role = req.body.role;
  if (typeof req.body.isActive === 'boolean') target.isActive = req.body.isActive;
  await target.save();

  return sendSuccess(res, {
    message: 'User updated successfully',
    data: { user: target.toPublicJSON() },
  });
});
