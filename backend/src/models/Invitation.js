import mongoose from 'mongoose';

export const INVITATION_STATUSES = ['Pending', 'Accepted', 'Rejected', 'Expired'];

const invitationSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    role: {
      type: String,
      enum: ['Team Manager', 'Project Manager', 'Team Member'],
      default: 'Team Member',
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'Pending',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

invitationSchema.index({ email: 1, team: 1, status: 1 });
invitationSchema.index({ expiresAt: 1 });

export const Invitation = mongoose.model('Invitation', invitationSchema);
