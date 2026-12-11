// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/lib/op/use-unread-message-count.ts (설명 주석 없음)
import { useQuery, useQueryClient } from "@/screens/operator/shims/react-query";
import { useEffect } from "react";
import { useOpAuth } from "@/screens/operator/console/web/components/op/auth-client-provider";
import { useOpNotificationStream } from "@/screens/operator/console/web/lib/op/use-op-notification-stream";
import { connectOpChatSocket } from "@/screens/operator/console/web/lib/op-chat-realtime";
import { orpc } from "@/screens/operator/shims/orpc";

// 헤더 채팅 버튼과 모바일 하단 탭이 공유하는 안 읽은 메시지 총합 훅.
// 새 메시지·읽음 처리 신호를 받으면 서버 정본을 다시 조회해 중복 증감을 피한다.
// 소켓이 연결되지 않은 상황(방 밖·다른 탭)에서도 알림 SSE가 같은 갱신을 밀어 준다.
export function useUnreadMessageCount(): number {
  const { isAuthenticated } = useOpAuth();
  const queryClient = useQueryClient();

  useOpNotificationStream(isAuthenticated);

  const query = useQuery({
    ...orpc.op.chats.unreadState.queryOptions(),
    enabled: isAuthenticated,
  });

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const socket = connectOpChatSocket();
    const refresh = () => {
      queryClient
        .invalidateQueries({
          queryKey: orpc.op.chats.unreadState.queryKey(),
        })
        .catch(() => undefined);
    };

    socket.on("chat:list:updated", refresh);

    return () => {
      socket.off("chat:list:updated", refresh);
    };
  }, [isAuthenticated, queryClient]);

  return query.data?.unreadMessageCount ?? 0;
}
