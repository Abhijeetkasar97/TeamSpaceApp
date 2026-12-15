import mongoose from 'mongoose';
import { User, Team, TeamMember, Project, ProjectMember } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/ApiResponse.js';
import { verifyAccessToken } from '../utils/jwt.js';

export const isAdminRole = (role) => role === 'Super Admin' || role === 'Admin';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  let token = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.cookies?.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required');
  }

  const decoded = verifyAccessToken(token);
  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new ApiError(401, 'User account is unavailable or deactivated');
  }

  req.user = user;
  next();
});

export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new ApiError(403, 'Insufficient permissions for this action'));
  }
  return next();
};

export const ensureTeamAccess = async (user, teamId, { requireManager = false } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(teamId)) {
    throw new ApiError(400, 'Invalid team ID');
  }

  const team = await Team.findById(teamId);
  if (!team || team.isArchived) {
    throw new ApiError(404, 'Team not found');
  }

  if (isAdminRole(user.role)) {
    return { team, membership: null, isManager: true };
  }

  const membership = await TeamMember.findOne({ team: teamId, user: user._id });
  const isOwner = team.owner.toString() === user._id.toString();

  if (!membership && !isOwner) {
    throw new ApiError(403, 'You do not have access to this team');
  }

  const isManager =
    isOwner || membership?.role === 'Team Manager';

  if (requireManager && !isManager) {
    throw new ApiError(403, 'Team manager privileges required');
  }

  return { team, membership, isManager };
};

export const ensureProjectAccess = async (user, projectId, { requireManager = false } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new ApiError(400, 'Invalid project ID');
  }

  const project = await Project.findById(projectId);
  if (!project || project.isArchived) {
    throw new ApiError(404, 'Project not found');
  }

  if (isAdminRole(user.role)) {
    return { project, projectMember: null, teamMember: null, isManager: true };
  }

  const [projectMember, teamMember] = await Promise.all([
    ProjectMember.findOne({ project: projectId, user: user._id }),
    TeamMember.findOne({ team: project.team, user: user._id }),
  ]);

  const isProjectCreatorOrLead =
    project.manager.toString() === user._id.toString() ||
    project.createdBy.toString() === user._id.toString();

  if (!projectMember && !teamMember && !isProjectCreatorOrLead) {
    throw new ApiError(403, 'You do not have access to this project');
  }

  const isManager =
    isProjectCreatorOrLead ||
    projectMember?.role === 'Project Manager' ||
    teamMember?.role === 'Team Manager';

  if (requireManager && !isManager) {
    throw new ApiError(403, 'Project manager privileges required');
  }

  return { project, projectMember, teamMember, isManager };
};
