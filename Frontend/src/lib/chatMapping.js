// Turns what the backend returns into the chat and message objects the UI works with.

// A chat from the backend list. Its messages are loaded when it is opened (loaded: false until then).
const chatFromBackend = (chat) => ({
  id: chat.id,
  title: chat.title,
  conversationId: chat.conversation_id,
  messages: [],
  pinned: chat.is_pinned,
  updatedAt: Date.parse(chat.updated_at),
  loaded: false,
});

export const messagesFromBackend = (items) =>
  items.flatMap(({ content, ...answer }) => [
    { role: 'user', content, id: `${answer.message_id}-question` },
    { role: 'genie', ...answer },
  ]);


export const mergeChats = (inMemory, remote) => {
  const known = new Set(inMemory.map((c) => c.conversationId).filter(Boolean));
  return [...inMemory, ...remote.filter((r) => !known.has(r.conversation_id)).map(chatFromBackend)];
};
