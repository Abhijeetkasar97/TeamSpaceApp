import {
  ActivityLog,
  Conversation,
  Invitation,
  Project,
  ProjectMember,
  Task,
  Team,
  TeamMember,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { ensureTeamAccess, isAdminRole } from '../middleware/authMiddleware.js';
import { generateRandomToken } from '../utils/jwt.js';
import { env } from '../config/env.js';
import { sendTeamInvitationEmail } from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';
import { logActivity } from '../services/activityService.js';

export const listTeams = asyncHandler(async (req, res) => {
  let teamIds = null;

  if (!isAdminRole(req.user.role)) {
    const memberships = await TeamMember.find({ user: req.user._id }).select('team role');
    const owned = await Team.find({ owner: req.user._id, isArchived: false }).select('_id');
    const idSet = new Set([
      ...memberships.map((m) => m.team.toString()),
      ...owned.map((t) => t._id.toString()),
    ]);
    teamIds = [...idSet];
  }

  const filter = { isArchived: false };
  if (teamIds) {
    filter._id = { $in: teamIds };
  }
  if (req.query.search) {
    filter.name = { $regex: req.query.search, $options: 'i' };
  }

  const teams = await Team.find(filter)
    .populate('owner', 'name email avatar')
    .sort({ createdAt: -1 })
    .lean();

  const teamObjectIds = teams.map((t) => t._id);
  const [memberCounts, projectCounts, userMemberships] = await Promise.all([
    TeamMember.aggregate([
      { $match: { team: { $in: teamObjectIds } } },
      { $group: { _id: '$team', count: { $sum: 1 } } },
    ]),
    Project.aggregate([
      { $match: { team: { $in: teamObjectIds }, isArchived: false } },
      { $group: { _id: '$team', count: { $sum: 1 } } },
    ]),
    TeamMember.find({ team: { $in: teamObjectIds }, user: req.user._id }).lean(),
  ]);

  const memberCountMap = new Map(memberCounts.map((c) => [c._id.toString(), c.count]));
  const projectCountMap = new Map(projectCounts.map((c) => [c._id.toString(), c.count]));
  const myRoleMap = new Map(userMemberships.map((m) => [m.team.toString(), m.role]));

  const enriched = teams.map((team) => ({
    ...team,
    memberCount: memberCountMap.get(team._id.toString()) || 1,
    projectCount: projectCountMap.get(team._id.toString()) || 0,
    myRole:
      myRoleMap.get(team._id.toString()) ||
      (team.owner?._id?.toString() === req.user._id.toString() ? 'Team Manager' : req.user.role),
  }));

  return sendSuccess(res, {
    message: 'Teams retrieved',
    data: enriched,
  });
});

export const createTeam = asyncHandler(async (req, res) => {
  const { name, description, tags, settings } = req.body;

  const team = await Team.create({
    name,
    description: description || '',
    tags: tags || [],
    settings: settings || {},
    owner: req.user._id,
  });

  await TeamMember.create({
    team: team._id,
    user: req.user._id,
    role: 'Team Manager',
    invitedBy: req.user._id,
  });

  await Conversation.create({
    type: 'team',
    name: `${team.name} Channel`,
    team: team._id,
    participants: [req.user._id],
    admins: [req.user._id],
    createdBy: req.user._id,
  });

  await logActivity({
    actor: req.user._id,
    action: 'team_created',
    entityType: 'Team',
    entityId: team._id,
    team: team._id,
    summary: `${req.user.name} created team "${team.name}"`,
  });

  const populated = await Team.findById(team._id).populate('owner', 'name email avatar');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Team created successfully',
    data: { ...populated.toObject(), memberCount: 1, projectCount: 0, myRole: 'Team Manager' },
  });
});

export const getTeamDetails = asyncHandler(async (req, res) => {
  const { team, isManager } = await ensureTeamAccess(req.user, req.params.id);

  const [populatedTeam, members, projects, invitations, activities] = await Promise.all([
    Team.findById(team._id).populate('owner', 'name email avatar role'),
    TeamMember.find({ team: team._id })
      .populate('user', 'name email avatar role jobTitle department isOnline lastSeen')
      .sort({ joinedAt: 1 }),
    Project.find({ team: team._id, isArchived: false })
      .populate('manager', 'name email avatar')
      .sort({ createdAt: -1 }),
    Invitation.find({ team: team._id, status: 'Pending' })
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 }),
    ActivityLog.find({ team: team._id })
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(25),
  ]);

  return sendSuccess(res, {
    message: 'Team details retrieved',
    data: {
      team: populatedTeam,
      members,
      projects,
      invitations,
      activities,
      isManager,
    },
  });
});

export const getTeamDashboard = asyncHandler(async (req, res) => {
  const { team } = await ensureTeamAccess(req.user, req.params.id);

  const [projects, tasks, memberCount, activities] = await Promise.all([
    Project.find({ team: team._id, isArchived: false }).lean(),
    Task.find({ team: team._id }).populate('assignees', 'name email avatar').lean(),
    TeamMember.countDocuments({ team: team._id }),
    ActivityLog.find({ team: team._id })
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const now = new Date();
  const tasksByStatus = {
    'To Do': 0,
    'In Progress': 0,
    'In Review': 0,
    Completed: 0,
  };
  let overdueTasks = 0;

  for (const task of tasks) {
    tasksByStatus[task.status] = (tasksByStatus[task.status] || 0) + 1;
    if (task.deadline && new Date(task.deadline) < now && task.status !== 'Completed') {
      overdueTasks += 1;
    }
  }

  return sendSuccess(res, {
    message: 'Team dashboard retrieved',
    data: {
      team,
      metrics: {
        memberCount,
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'Active').length,
        completedProjects: projects.filter((p) => p.status === 'Completed').length,
        totalTasks: tasks.length,
        completedTasks: tasksByStatus.Completed,
        overdueTasks,
      },
      tasksByStatus,
      projects,
      activities,
    },
  });
});

export const updateTeam = asyncHandler(async (req, res) => {
  const { team } = await ensureTeamAccess(req.user, req.params.id, { requireManager: true });

  const { name, description, tags, settings } = req.body;
  if (name !== undefined) team.name = name;
  if (description !== undefined) team.description = description;
  if (tags !== undefined) team.tags = tags;
  if (settings !== undefined) {
    team.settings = { ...team.settings?.toObject?.(), ...settings };
  }

  await team.save();

  await logActivity({
    actor: req.user._id,
    action: 'team_updated',
    entityType: 'Team',
    entityId: team._id,
    team: team._id,
    summary: `${req.user.name} updated team "${team.name}"`,
  });

  return sendSuccess(res, {
    message: 'Team updated successfully',
    data: team,
  });
});

export const deleteTeam = asyncHandler(async (req, res) => {
  const { team } = await ensureTeamAccess(req.user, req.params.id, { requireManager: true });

  if (team.owner.toString() !== req.user._id.toString() && !isAdminRole(req.user.role)) {
    throw new ApiError(403, 'Only the team owner or an administrator can delete this team');
  }

  team.isArchived = true;
  await team.save();

  await logActivity({
    actor: req.user._id,
    action: 'team_deleted',
    entityType: 'Team',
    entityId: team._id,
    team: team._id,
    summary: `${req.user.name} archived team "${team.name}"`,
  });

  return sendSuccess(res, { message: 'Team deleted successfully' });
});

export const inviteToTeam = asyncHandler(async (req, res) => {
  const { team, membership } = await ensureTeamAccess(req.user, req.params.id);

  const canInvite =
    isAdminRole(req.user.role) ||
    team.owner.toString() === req.user._id.toString() ||
    membership?.role === 'Team Manager' ||
    team.settings?.allowMemberInvites !== false;

  if (!canInvite) {
    throw new ApiError(403, 'Only team managers can send invitations for this team');
  }

  const { email, role, projectId } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    const alreadyMember = await TeamMember.findOne({ team: team._id, user: existingUser._id });
    if (alreadyMember) {
      throw new ApiError(409, 'This user is already a member of the team');
    }
  }

  const pendingInvite = await Invitation.findOne({
    email,
    team: team._id,
    status: 'Pending',
    expiresAt: { $gt: new Date() },
  });

  if (pendingInvite) {
    throw new ApiError(409, 'An active invitation has already been sent to this email');
  }

  const token = generateRandomToken(24);
  const invitation = await Invitation.create({
    email,
    team: team._id,
    project: projectId || null,
    role,
    invitedBy: req.user._id,
    token,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const clientBase = env.clientUrls[0] || 'http://localhost:5173';
  const inviteUrl = `${clientBase}/teams?invite=${token}`;

  await sendTeamInvitationEmail({
    to: email,
    teamName: team.name,
    inviterName: req.user.name,
    role,
    inviteUrl,
  });

  if (existingUser) {
    await createNotification({
      recipient: existingUser._id,
      sender: req.user._id,
      type: 'team_invitation',
      title: `Invitation to join ${team.name}`,
      message: `${req.user.name} invited you to join "${team.name}" as ${role}.`,
      link: '/teams',
      metadata: { invitationId: invitation._id, teamId: team._id },
    });
  }

  await logActivity({
    actor: req.user._id,
    action: 'member_invited',
    entityType: 'Invitation',
    entityId: invitation._id,
    team: team._id,
    summary: `${req.user.name} invited ${email} to ${team.name}`,
  });

  const populated = await Invitation.findById(invitation._id)
    .populate('team', 'name description')
    .populate('invitedBy', 'name email');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Invitation sent successfully',
    data: populated,
  });
});

export const updateTeamMemberRole = asyncHandler(async (req, res) => {
  const { team } = await ensureTeamAccess(req.user, req.params.id, { requireManager: true });
  const { userId } = req.params;

  if (team.owner.toString() === userId && req.body.role !== 'Team Manager') {
    throw new ApiError(400, 'Cannot downgrade the team owner role');
  }

  const member = await TeamMember.findOneAndUpdate(
    { team: team._id, user: userId },
    { role: req.body.role },
    { new: true }
  ).populate('user', 'name email avatar role');

  if (!member) {
    throw new ApiError(404, 'Team member not found');
  }

  await logActivity({
    actor: req.user._id,
    action: 'team_role_updated',
    entityType: 'Team',
    entityId: team._id,
    team: team._id,
    summary: `${req.user.name} updated ${member.user.name}'s role to ${req.body.role}`,
  });

  return sendSuccess(res, {
    message: 'Member role updated',
    data: member,
  });
});

export const removeTeamMember = asyncHandler(async (req, res) => {
  const { team } = await ensureTeamAccess(req.user, req.params.id, { requireManager: true });
  const { userId } = req.params;

  if (team.owner.toString() === userId) {
    throw new ApiError(400, 'Cannot remove the team owner');
  }

  const removed = await TeamMember.findOneAndDelete({ team: team._id, user: userId });
  if (!removed) {
    throw new ApiError(404, 'Team member not found');
  }

  await Conversation.updateMany(
    { team: team._id },
    { $pull: { participants: userId, admins: userId } }
  );

  await logActivity({
    actor: req.user._id,
    action: 'member_removed',
    entityType: 'Team',
    entityId: team._id,
    team: team._id,
    summary: `${req.user.name} removed a member from ${team.name}`,
  });

  return sendSuccess(res, { message: 'Member removed from team' });
});

export const listMyInvitations = asyncHandler(async (req, res) => {
  const invitations = await Invitation.find({
    email: req.user.email,
    status: 'Pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('team', 'name description')
    .populate('project', 'name key')
    .populate('invitedBy', 'name email avatar')
    .sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Invitations retrieved',
    data: invitations,
  });
});

export const respondToInvitation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const action = req.path.endsWith('/accept') ? 'accept' : 'reject';

  const invitation = await Invitation.findById(id).populate('team', 'name');
  if (!invitation) {
    throw new ApiError(404, 'Invitation not found');
  }

  if (invitation.email !== req.user.email.toLowerCase()) {
    throw new ApiError(403, 'This invitation is addressed to another email');
  }

  if (invitation.status !== 'Pending') {
    throw new ApiError(400, `Invitation has already been ${invitation.status.toLowerCase()}`);
  }

  if (invitation.expiresAt < new Date()) {
    invitation.status = 'Expired';
    await invitation.save();
    throw new ApiError(400, 'Invitation has expired');
  }

  if (action === 'reject') {
    invitation.status = 'Rejected';
    invitation.respondedAt = new Date();
    await invitation.save();
    return sendSuccess(res, { message: 'Invitation rejected', data: invitation });
  }

  await TeamMember.findOneAndUpdate(
    { team: invitation.team._id, user: req.user._id },
    {
      team: invitation.team._id,
      user: req.user._id,
      role: invitation.role,
      invitedBy: invitation.invitedBy,
    },
    { upsert: true, new: true }
  );

  if (invitation.project) {
    await ProjectMember.findOneAndUpdate(
      { project: invitation.project, user: req.user._id },
      {
        project: invitation.project,
        user: req.user._id,
        role: 'Contributor',
        addedBy: invitation.invitedBy,
      },
      { upsert: true, new: true }
    );
  }

  await Conversation.updateOne(
    { team: invitation.team._id, type: 'team' },
    { $addToSet: { participants: req.user._id } }
  );

  invitation.status = 'Accepted';
  invitation.respondedAt = new Date();
  invitation.acceptedBy = req.user._id;
  await invitation.save();

  await createNotification({
    recipient: invitation.invitedBy,
    sender: req.user._id,
    type: 'team_invitation',
    title: 'Invitation Accepted',
    message: `${req.user.name} accepted your invitation to join ${invitation.team.name}.`,
    link: `/teams/${invitation.team._id}`,
  });

  await logActivity({
    actor: req.user._id,
    action: 'invitation_accepted',
    entityType: 'Team',
    entityId: invitation.team._id,
    team: invitation.team._id,
    summary: `${req.user.name} joined team "${invitation.team.name}"`,
  });

  return sendSuccess(res, {
    message: 'Invitation accepted',
    data: invitation,
  });
});
