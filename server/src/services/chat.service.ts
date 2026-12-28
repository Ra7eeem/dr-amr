import { ChatMessage, IChatMessage } from '../models';
import { RealtimeService } from '../realtime/socket.server';
import { BadRequestError } from '../utils/errors';

export class ChatService {
  static async listRecentMessages(limit = 50): Promise<IChatMessage[]> {
    const messages = await ChatMessage.find()
      .sort({ createdAt: -1 })
      .limit(limit);

    return messages.reverse();
  }

  static async sendMessage(
    sender: { id: string; name: string; role: string },
    messageText: string
  ): Promise<IChatMessage> {
    const text = (messageText || '').trim();
    if (!text) {
      throw new BadRequestError('نص الرسالة مطلوب');
    }

    const senderRole =
      sender.role === 'ADMIN'
        ? 'ADMIN'
        : sender.role === 'DOCTOR'
        ? 'DOCTOR'
        : 'RECEPTION';

    const newMsg = await ChatMessage.create({
      senderId: sender.id,
      senderName: sender.name || 'مستخدم',
      senderRole,
      message: text,
      isRead: false,
    });

    const msgJson = newMsg.toJSON();

    // بث الرسالة في الوقت الفعلي لكل الأجهزة المتصلة
    RealtimeService.emitChatMessage(msgJson);

    return newMsg;
  }

  static async markMessagesAsRead(reader: {
    id: string;
    name: string;
    role: string;
  }): Promise<{
    updatedCount: number;
    messageIds: string[];
    readAt: string | null;
    readByName: string | null;
  }> {
    if (!reader?.id) {
      return { updatedCount: 0, messageIds: [], readAt: null, readByName: null };
    }

    const unreadMessages = await ChatMessage.find({
      senderId: { $ne: reader.id },
      isRead: false,
    })
      .select('_id')
      .lean();

    if (unreadMessages.length === 0) {
      return { updatedCount: 0, messageIds: [], readAt: null, readByName: null };
    }

    const messageIds = unreadMessages.map((msg) => String(msg._id));
    const readAtDate = new Date();
    const readAt = readAtDate.toISOString();
    const readByName = reader.name || 'مستخدم';

    await ChatMessage.updateMany(
      { _id: { $in: messageIds }, isRead: false },
      {
        $set: {
          isRead: true,
          readAt: readAtDate,
          readById: reader.id,
          readByName,
        },
      }
    );

    RealtimeService.emitChatMessagesRead({
      messageIds,
      readById: reader.id,
      readByName,
      readAt,
    });

    return {
      updatedCount: messageIds.length,
      messageIds,
      readAt,
      readByName,
    };
  }
}

