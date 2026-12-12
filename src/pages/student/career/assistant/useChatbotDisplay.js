// Display copy of a chatbot reply in the selected language (see
// services/chatbotDisplayText.js). The stored reply stays as received.

import { useMemo } from "react";

import { useApiText } from "../../../../i18n/useApiText";
import { mapChatbotText } from "../../../../services/chatbotDisplayText";

export function useChatbotDisplay(data) {
  const { tx } = useApiText();
  return useMemo(() => (data && typeof data === "object" ? mapChatbotText(data, tx) : data), [data, tx]);
}
