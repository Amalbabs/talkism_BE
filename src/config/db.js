import mongoose from 'mongoose';
import User from '../models/User.js';

export async function connectDB(uri) {
  await mongoose.connect(uri, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 5000,
  });
  console.log('MongoDB connected.');
  await User.createIndexes();
}

export function disconnectDB() {
  return mongoose.disconnect();
}
