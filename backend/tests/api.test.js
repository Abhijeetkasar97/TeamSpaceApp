import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';

let mongod;
let app;
let adminToken;
let memberToken;
let adminUser;
let memberUser;
let teamId;
let invitationId;
let projectId;
let taskId;
let conversationId;
let eventId;
let fileId;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('TeamSpace Full-Stack Backend APIs', () => {
  it('returns health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('registers first user as Super Admin and second as Team Member', async () => {
    const res1 = await request(app).post('/api/auth/register').send({
      name: 'Alice Admin',
      email: 'alice@teamspace.dev',
      password: 'Password123!',
      jobTitle: 'Engineering Lead',
    });
    expect(res1.status).toBe(201);
    expect(res1.body.data.user.role).toBe('Super Admin');
    adminToken = res1.body.data.accessToken;
    adminUser = res1.body.data.user;

    const res2 = await request(app).post('/api/auth/register').send({
      name: 'Bob Member',
      email: 'bob@teamspace.dev',
      password: 'Password123!',
    });
    expect(res2.status).toBe(201);
    expect(res2.body.data.user.role).toBe('Team Member');
    memberToken = res2.body.data.accessToken;
    memberUser = res2.body.data.user;
  });

  it('logs in, fetches profile, updates profile, and resets password', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'bob@teamspace.dev',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();

    const refreshRes = await request(app).post('/api/auth/refresh').send({
      refreshToken: loginRes.body.data.refreshToken,
    });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    const profileRes = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ bio: 'Full-stack engineer', themePreference: 'light' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.bio).toBe('Full-stack engineer');

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'bob@teamspace.dev' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.resetToken;

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewPassword123!',
    });
    expect(resetRes.status).toBe(200);

    const newLoginRes = await request(app).post('/api/auth/login').send({
      email: 'bob@teamspace.dev',
      password: 'NewPassword123!',
    });
    expect(newLoginRes.status).toBe(200);
    memberToken = newLoginRes.body.data.accessToken;
  });

  it('creates a team, invites a member, and accepts invitation', async () => {
    const teamRes = await request(app)
      .post('/api/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Core Platform', description: 'Main product engineering team' });
    expect(teamRes.status).toBe(201);
    teamId = teamRes.body.data._id;

    const inviteRes = await request(app)
      .post(`/api/teams/${teamId}/invite`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'bob@teamspace.dev', role: 'Project Manager' });
    expect(inviteRes.status).toBe(201);
    invitationId = inviteRes.body.data._id;

    const myInvites = await request(app)
      .get('/api/invitations')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(myInvites.status).toBe(200);
    expect(myInvites.body.data.length).toBe(1);

    const acceptRes = await request(app)
      .post(`/api/invitations/${invitationId}/accept`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('Accepted');

    const teamDash = await request(app)
      .get(`/api/teams/${teamId}/dashboard`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(teamDash.status).toBe(200);
    expect(teamDash.body.data.metrics.memberCount).toBe(2);
  });

  it('creates a project with milestones and tasks with subtasks/comments/Kanban move', async () => {
    const projRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'TeamSpace v2 Launch',
        description: 'Build production collaboration suite',
        team: teamId,
        manager: adminUser.id,
        status: 'Active',
        priority: 'High',
        members: [memberUser.id],
      });
    expect(projRes.status).toBe(201);
    projectId = projRes.body.data._id;

    const milestoneRes = await request(app)
      .post(`/api/projects/${projectId}/milestones`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Beta Release', dueDate: new Date(Date.now() + 86400000 * 7).toISOString() });
    expect(milestoneRes.status).toBe(201);
    expect(milestoneRes.body.data.length).toBe(1);

    const taskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Implement Kanban real-time sync',
        description: 'Connect drag-and-drop to backend APIs',
        project: projectId,
        assignees: [memberUser.id],
        priority: 'High',
        status: 'To Do',
        deadline: new Date(Date.now() + 86400000 * 3).toISOString(),
        labels: ['Frontend', 'Socket.IO'],
      });
    expect(taskRes.status).toBe(201);
    taskId = taskRes.body.data._id;

    const subRes = await request(app)
      .post(`/api/tasks/${taskId}/subtasks`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ title: 'Create move endpoint' });
    expect(subRes.status).toBe(201);

    const comRes = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ content: 'Working on this now!' });
    expect(comRes.status).toBe(201);

    const moveRes = await request(app)
      .patch(`/api/tasks/${taskId}/move`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ status: 'Completed', order: 0 });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.status).toBe('Completed');

    const projDetails = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(projDetails.status).toBe(200);
    expect(projDetails.body.data.project.progress).toBe(100);
  });

  it('serves dashboard analytics, chat, notifications, calendar, files, and AI endpoints', async () => {
    const dashRes = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summary.totalTeams).toBe(1);
    expect(dashRes.body.data.summary.totalProjects).toBe(1);
    expect(dashRes.body.data.summary.completedTasks).toBe(1);

    // Chat
    const convRes = await request(app)
      .post('/api/chat/conversations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ type: 'direct', participantIds: [memberUser.id] });
    expect(convRes.status).toBe(201);
    conversationId = convRes.body.data._id;

    const msgRes = await request(app)
      .post(`/api/chat/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ content: 'Hey Bob, great work on the Kanban sync!' });
    expect(msgRes.status).toBe(201);

    const readRes = await request(app)
      .post(`/api/chat/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(readRes.status).toBe(200);

    // Notifications
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThan(0);

    const markAllRes = await request(app)
      .post('/api/notifications/mark-all-read')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(markAllRes.status).toBe(200);

    // Calendar
    const calCreateRes = await request(app)
      .post('/api/calendar')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Sprint Planning',
        type: 'meeting',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 3600000).toISOString(),
        team: teamId,
        project: projectId,
      });
    expect(calCreateRes.status).toBe(201);
    eventId = calCreateRes.body.data._id;

    const calListRes = await request(app)
      .get('/api/calendar')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(calListRes.status).toBe(200);
    expect(calListRes.body.data.some((item) => item._id === eventId)).toBe(true);

    // Files
    const uploadRes = await request(app)
      .post('/api/files/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('project', projectId)
      .attach('file', Buffer.from('TeamSpace Spec Document'), 'spec.txt');
    expect(uploadRes.status).toBe(201);
    fileId = uploadRes.body.data._id;

    const filesRes = await request(app)
      .get('/api/files')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(filesRes.status).toBe(200);
    expect(filesRes.body.data.some((f) => f._id === fileId)).toBe(true);

    const delFileRes = await request(app)
      .delete(`/api/files/${fileId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delFileRes.status).toBe(200);

    // AI
    const aiDescRes = await request(app)
      .post('/api/ai/task-description')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Implement RBAC audit log' });
    expect(aiDescRes.status).toBe(200);
    expect(aiDescRes.body.data.description).toBeTruthy();

    const aiPlanRes = await request(app)
      .post('/api/ai/project-plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Mobile Companion', goal: 'Build iOS and Android client', durationWeeks: 6 });
    expect(aiPlanRes.status).toBe(200);
    expect(aiPlanRes.body.data.plan.milestones.length).toBeGreaterThan(0);

    const aiSummaryRes = await request(app)
      .post('/api/ai/project-summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ projectId });
    expect(aiSummaryRes.status).toBe(200);
    expect(aiSummaryRes.body.data.summary.metrics.completionRate).toBe(100);

    const aiInsightsRes = await request(app)
      .get('/api/ai/productivity-insights')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(aiInsightsRes.status).toBe(200);
    expect(aiInsightsRes.body.data.insights.length).toBeGreaterThan(0);
  });
});
