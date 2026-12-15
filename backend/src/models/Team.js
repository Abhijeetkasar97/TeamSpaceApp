import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [80, 'Team name cannot exceed 80 characters'],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters'],
      default: '',
    },
    avatar: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tags: [{ type: String, trim: true, maxlength: 30 }],
    settings: {
      isPrivate: { type: Boolean, default: false },
      allowMemberInvites: { type: Boolean, default: true },
    },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

teamSchema.index({ owner: 1 });
teamSchema.index({ name: 'text', description: 'text' });

teamSchema.pre('validate', function generateSlug(next) {
  if (this.name && (!this.slug || this.isModified('name'))) {
    const base = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const suffix = Math.random().toString(36).slice(2, 7);
    this.slug = `${base || 'team'}-${suffix}`;
  }
  next();
});

export const Team = mongoose.model('Team', teamSchema);
