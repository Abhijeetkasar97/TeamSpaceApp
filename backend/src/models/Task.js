import mongoose from 'mongoose';

export const TASK_STATUSES = ['To Do', 'In Progress', 'In Review', 'Completed'];
export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [2, 'Task title must be at least 2 characters'],
      maxlength: [180, 'Task title cannot exceed 180 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [4000, 'Description cannot exceed 4000 characters'],
      default: '',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'To Do',
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'Medium',
    },
    startDate: { type: Date, default: null },
    deadline: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    labels: [{ type: String, trim: true, maxlength: 30 }],
    category: { type: String, trim: true, maxlength: 60, default: 'General' },
    order: { type: Number, default: 0 },
    dependencies: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task',
      },
    ],
    estimatedHours: { type: Number, min: 0, default: 0 },
    actualHours: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

taskSchema.index({ project: 1, status: 1, order: 1 });
taskSchema.index({ team: 1, status: 1 });
taskSchema.index({ assignees: 1, status: 1 });
taskSchema.index({ deadline: 1 });
taskSchema.index({ title: 'text', description: 'text' });

taskSchema.pre('save', function syncCompletedAt(next) {
  if (this.isModified('status')) {
    if (this.status === 'Completed' && !this.completedAt) {
      this.completedAt = new Date();
    } else if (this.status !== 'Completed') {
      this.completedAt = null;
    }
  }
  next();
});

export const Task = mongoose.model('Task', taskSchema);
