// 1:1 대화 state for every blog screen (docs/dm-chat-design.md 3-1). Like BlogStateProvider, the provider wraps the /blog
// routes in app.tsx so an open conversation and a half-written message stay while moving between blog pages.
import { createContext, useContext, type ReactNode } from "react";
import { useChat, type ChatState } from "@/hooks/use-chat";

const SharedChatContext = createContext<ChatState | null>(null);
export const ChatContext = createContext<ChatState | null>(null);

export function ChatStateProvider({ children }: { children: ReactNode }) {
  return <SharedChatContext.Provider value={useChat()}>{children}</SharedChatContext.Provider>;
}

/** The shared state when a ChatStateProvider is above (the /blog layout), else null. */
export const useSharedChat = () => useContext(SharedChatContext);

export function useChatCtx(): ChatState {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChatCtx outside BlogApp");
  return ctx;
}
