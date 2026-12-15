import mongoose from 'mongoose';

export const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
export const PROJECT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const milestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    dueDate: { type: Date },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [120, 'Project name cannot exceed 120 characters'],
    },
    key: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 10,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: '',
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'Planning',
    },
    priority: {
      type: String,
      enum: PROJECT_PRIORITIES,
      default: 'Medium',
    },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    milestones: [milestoneSchema],
    tags: [{ type: String, trim: true, maxlength: 30 }],
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

projectSchema.index({ team: 1, status: 1 });
projectSchema.index({ manager: 1 });
projectSchema.index({ endDate: 1 });
projectSchema.index({ name: 'text', description: 'text' });

projectSchema.pre('validate', function assignKey(next) {
  if (!this.key && this.name) {
    const letters = this.name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    this.key = letters || 'PRJ';
  }
  next();
});

export const Project = mongoose.model('Project', projectSchema);
