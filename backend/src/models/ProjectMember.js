import mongoose from 'mongoose';

export const PROJECT_MEMBER_ROLES = ['Project Manager', 'Contributor', 'Viewer'];

const projectMemberSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: PROJECT_MEMBER_ROLES,
      default: 'Contributor',
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

projectMemberSchema.index({ project: 1, user: 1 }, { unique: true });
projectMemberSchema.index({ user: 1 });

export const ProjectMember = mongoose.model('ProjectMember', projectMemberSchema);
