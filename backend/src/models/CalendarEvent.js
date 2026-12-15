import mongoose from 'mongoose';

export const EVENT_TYPES = ['meeting', 'deadline', 'milestone', 'reminder', 'event'];

const calendarEventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    type: {
      type: String,
      enum: EVENT_TYPES,
      default: 'event',
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    allDay: {
      type: Boolean,
      default: false,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    attendees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    location: { type: String, trim: true, maxlength: 200, default: '' },
    color: { type: String, trim: true, default: '#6366f1' },
  },
  { timestamps: true }
);

calendarEventSchema.index({ startDate: 1, endDate: 1 });
calendarEventSchema.index({ team: 1 });
calendarEventSchema.index({ project: 1 });
calendarEventSchema.index({ createdBy: 1 });

export const CalendarEvent = mongoose.model('CalendarEvent', calendarEventSchema);
