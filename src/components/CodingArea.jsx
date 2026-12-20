"use client";

import {
  Box,
  Button,
  Flex,
  HStack,
  Select,
  Text,
  useToast,
} from "@chakra-ui/react";
import dynamic from "next/dynamic";
import { useRef, useState, useEffect, useContext } from "react";
import { AppearanceContext } from "./Appearance";
import { useParams } from "next/navigation";
import socket from "../services/socket";
import { getRoomName, getUsername } from "../services/username";
import { TerminalIcon, CheckIcon, PlayIcon } from "./icons";

/* Monaco touches window — never render it on the server */
const Editor = dynamic(
  () => import("@monaco-editor/react").then((m) => m.Editor),
  { ssr: false },
);

const LANGUAGES = [
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
  { id: "python", label: "Python", monaco: "python" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "cpp", label: "C++", monaco: "cpp" },
];

/* Monaco ships rich IntelliSense only for JS/TS/JSON/CSS/HTML.
   Python/Java/C++ get colorization only — these providers fill the gap. */
const COMPLETIONS = {
  python: {
    keywords: [
      "def",
      "class",
      "if",
      "elif",
      "else",
      "for",
      "while",
      "return",
      "import",
      "from",
      "as",
      "with",
      "try",
      "except",
      "finally",
      "raise",
      "pass",
      "break",
      "continue",
      "lambda",
      "in",
      "is",
      "and",
      "or",
      "not",
      "True",
      "False",
      "None",
      "self",
      "global",
      "yield",
      "assert",
      "del",
      "print",
      "input",
      "range",
      "len",
      "str",
      "int",
      "float",
      "list",
      "dict",
      "set",
      "tuple",
      "open",
    ],
    snippets: [
      ["def", "def ${1:name}(${2:args}):\n\t${0}"],
      ["class", "class ${1:Name}:\n\tdef __init__(self${2:, args}):\n\t\t${0}"],
      ["for", "for ${1:item} in ${2:iterable}:\n\t${0}"],
      ["while", "while ${1:condition}:\n\t${0}"],
      ["ifmain", 'if __name__ == "__main__":\n\t${0}'],
      ["try", "try:\n\t${1}\nexcept ${2:Exception} as e:\n\t${0}"],
      ["main", "print(${1})${0}"],
    ],
  },
  java: {
    keywords: [
      "public",
      "private",
      "protected",
      "static",
      "void",
      "class",
      "interface",
      "extends",
      "implements",
      "new",
      "return",
      "if",
      "else",
      "for",
      "while",
      "do",
      "switch",
      "case",
      "break",
      "continue",
      "try",
      "catch",
      "finally",
      "throw",
      "throws",
      "this",
      "super",
      "import",
      "package",
      "int",
      "double",
      "float",
      "boolean",
      "char",
      "String",
      "long",
      "short",
      "byte",
      "abstract",
      "final",
      "enum",
      "instanceof",
      "null",
      "true",
      "false",
      "System.out.println",
    ],
    snippets: [
      ["main", "public static void main(String[] args) {\n\t${0}\n}"],
      ["class", "public class ${1:Name} {\n\t${0}\n}"],
      ["for", "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}"],
      ["if", "if (${1:condition}) {\n\t${0}\n}"],
      ["sout", "System.out.println(${1});${0}"],
      ["psvm", "public static void main(String[] args) {\n\t${0}\n}"],
    ],
  },
  cpp: {
    keywords: [
      "#include <iostream>",
      "using namespace std;",
      "int",
      "double",
      "float",
      "char",
      "bool",
      "void",
      "long",
      "auto",
      "const",
      "class",
      "struct",
      "public",
      "private",
      "protected",
      "template",
      "typename",
      "return",
      "if",
      "else",
      "for",
      "while",
      "do",
      "switch",
      "case",
      "break",
      "continue",
      "try",
      "catch",
      "throw",
      "new",
      "delete",
      "nullptr",
      "true",
      "false",
      "std::",
      "vector",
      "string",
      "cout",
      "cin",
      "endl",
      "printf",
      "size_t",
    ],
    snippets: [
      ["main", "#include <iostream>\n\nint main() {\n\t${0}\n\treturn 0;\n}"],
      ["for", "for (${1:int i = 0}; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}"],
      ["while", "while (${1:condition}) {\n\t${0}\n}"],
      ["cout", "cout << ${1} << endl;${0}"],
      ["cin", "cin >> ${1};${0}"],
      ["vec", "std::vector<${1:int}> ${2:v};${0}"],
    ],
  },
};

function applyTheme(monaco) {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const token = (name) =>
    styles
      .getPropertyValue("--" + name)
      .trim()
      .replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
  const theme = root.dataset.syncTheme;
  monaco.editor.defineTheme("sync-" + theme, {
    base: theme === "dark" ? "vs-dark" : "vs",
    inherit: true,
    rules: Object.entries({
      keyword: "keyword",
      string: "string",
      number: "number",
      comment: "color-muted",
      identifier: "color-ink",
      delimiter: "color-ink-2",
      type: "color-accent",
    }).map(([tokenName, color]) => ({
      token: tokenName,
      foreground: token(color).slice(1),
    })),
    colors: {
      "editor.background": token("color-paper-2"),
      "editor.foreground": token("color-ink"),
      "editor.lineHighlightBackground": token("color-paper-3"),
      "editorLineNumber.foreground": token("color-muted"),
      "editorLineNumber.activeForeground": token("color-ink"),
      "editorCursor.foreground": token("color-accent"),
      "editor.selectionBackground": token("selection"),
      "editor.inactiveSelectionBackground": token("selection"),
    },
  });
  monaco.editor.setTheme("sync-" + theme);
}

const CodingArea = ({ setUsers }) => {
  const [codeValue, setCodeValue] = useState("");
  const { theme } = useContext(AppearanceContext);
  const monacoRef = useRef();
  useEffect(() => {
    if (monacoRef.current) applyTheme(monacoRef.current);
  }, [theme]);
  const { id: roomId } = useParams();

  const toast = useToast();
  const typingTimeoutRef = useRef(null);

  const [isTyping, setIsTyping] = useState(false);
  const [currentlyTypingUser, setCurrentlyTypingUser] = useState(null);
  const [language, setLanguage] = useState("javascript");
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const [output, setOutput] = useState(null);
  const [runBy, setRunBy] = useState("");

  useEffect(() => {
    socket.emit("joinRoom", {
      roomId,
      username: getUsername(),
      roomName: getRoomName(),
    });

    socket.on("codeUpdate", (code) => {
      setCodeValue(code);
    });

    socket.on("runUpdate", ({ running, output, by }) => {
      setRunning(Boolean(running));
      setOutput(output || null);
      setRunBy(by || "");
    });

    socket.on("userListUpdate", (users) => {
      setUsers(users);
    });

    socket.on("userJoined", (joinedUsername) => {
      toast({
        title: `${joinedUsername} joined the room`,
        status: "info",
        duration: 3000,
      });
    });

    socket.on("userLeft", (leftUsername) => {
      setCurrentlyTypingUser((current) =>
        current === leftUsername ? null : current,
      );
      toast({
        title: `${leftUsername} left the room`,
        status: "warning",
        duration: 3000,
      });
    });

    socket.on("userTyping", setCurrentlyTypingUser);
    socket.on("userStoppedTyping", (name) => {
      setCurrentlyTypingUser((current) => (current === name ? null : current));
    });

    return () => {
      socket.off("codeUpdate");
      socket.off("runUpdate");
      socket.off("userListUpdate");
      socket.off("userJoined");
      socket.off("userLeft");
      socket.off("userTyping");
      socket.off("userStoppedTyping");

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [roomId, setUsers, toast]);

  const handleCodeChange = (code) => {
    const username = getUsername();
    setCodeValue(code);
    socket.emit("codeChange", { roomId, code });

    if (!isTyping) {
      socket.emit("userTyping", { roomId, username });
      setIsTyping(true);
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("userStoppedTyping", { roomId, username });
      setIsTyping(false);
    }, 500);
  };

  const runCode = async () => {
    if (running || runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setOutput(null);
    setRunBy("");
    socket.emit("runUpdate", { roomId, running: true, output: null });
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code: codeValue }),
      });
      const data = await res.json();
      socket.emit("runUpdate", {
        roomId,
        running: false,
        output: res.ok
          ? data
          : { stdout: "", stderr: data.error || "Run failed.", code: 1 },
      });
    } catch {
      socket.emit("runUpdate", {
        roomId,
        running: false,
        output: {
          stdout: "",
          stderr: "Cannot reach the run service. Is the backend running?",
          code: 1,
        },
      });
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  };
  const runRef = useRef(runCode);
  runRef.current = runCode;

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const OnMount = (editor, monaco) => {
    monacoRef.current = monaco;
    applyTheme(monaco);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
      runRef.current(),
    );

    Object.entries(COMPLETIONS).forEach(([lang, { keywords, snippets }]) => {
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: [".", "_", ":", ">", "#"],
        provideCompletionItems: (model, position) => {
          const word = model.getWordUntilPosition(position);
          const range = new monaco.Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            word.endColumn,
          );
          return {
            suggestions: [
              ...keywords.map((k) => ({
                label: k,
                kind: monaco.languages.CompletionItemKind.Keyword,
                range,
                insertText: k,
              })),
              ...snippets.map(([label, insertText]) => ({
                label,
                kind: monaco.languages.CompletionItemKind.Snippet,
                range,
                insertText,
                insertTextRules:
                  monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              })),
            ],
          };
        },
      });
    });

    if (matchMedia("(min-width: 768px)").matches) editor.focus();
  };

  return (
    <Box
      as="main"
      flex={{ base: "none", md: 1 }}
      minW="0"
      bg="elevated"
      display="flex"
      flexDirection="column"
      minH="0"
    >
      <Flex
        align="center"
        gap="sm"
        px="md"
        py="sm"
        bg="elevated"
        borderBottom="1px solid"
        borderColor="hairline"
      >
        <Select
          aria-label="Programming language"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          size="sm"
          w="auto"
          fontSize="14px"
          bg="elevated"
          color="ink"
          border="1px solid"
          borderColor="hairline"
          rounded="sm"
          _hover={{ borderColor: "mute" }}
          _focusVisible={{
            outline: "2px solid var(--color-focus)",
            outlineOffset: "2px",
            boxShadow: "none",
          }}
        >
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </Select>
        <HStack flex="1" minW="0" spacing="xs" color="mute">
          {!currentlyTypingUser && <CheckIcon color="var(--color-accent)" />}
          <Text textStyle="bodySm" noOfLines={1}>
            {currentlyTypingUser ? currentlyTypingUser + " typing…" : "Synced"}
          </Text>
        </HStack>
        <Text
          textStyle="workspaceLabel"
          color="mute"
          display={{ base: "none", md: "block" }}
        >
          Ctrl + Enter
        </Text>
        <Button
          variant="primarySm"
          size="sm"
          leftIcon={<PlayIcon />}
          isLoading={running}
          onClick={runCode}
        >
          Run
        </Button>
      </Flex>

      {/* Code surface — fixed slice of viewport on mobile so the page
              can scroll; flex-fill inside the desktop app shell */}
      <Box
        flex={{ base: "none", md: 1 }}
        bg="workspace.background"
        color="workspace.text"
        h={{ base: "50dvh", md: "auto" }}
        minH="0"
      >
        <Editor
          height="100%"
          value={codeValue}
          onChange={handleCodeChange}
          loading={
            <Text color="mute" role="status">
              Loading editor…
            </Text>
          }
          language={LANGUAGES.find((l) => l.id === language)?.monaco}
          onMount={OnMount}
          options={{
            minimap: { enabled: false },
            fontFamily: "Geist Mono, monospace",
            fontSize: 16,
            lineNumbersMinChars: 3,
            lineHeight: 24,
            padding: { top: 16 },
            scrollBeyondLastLine: false,
            renderLineHighlight: "line",
            automaticLayout: true,
            cursorBlinking: "solid",
            tabSize: 2,
          }}
        />
      </Box>

      {/* Output console */}
      <Box
        flexShrink={0}
        h={{ base: "152px", md: "clamp(112px, 21dvh, 192px)" }}
        bg="workspace.console"
        color="workspace.text"
        borderTop="1px solid"
        borderColor="workspace.line"
        display="flex"
        flexDirection="column"
        minH="0"
      >
        <Flex
          align="center"
          justify="space-between"
          px="md"
          py="xs"
          borderBottom="1px solid"
          borderColor="workspace.line"
          flexShrink={0}
        >
          <HStack spacing="xs" minW="0">
            <TerminalIcon />
            <Text as="p" textStyle="workspaceLabel" color="mute">
              Output
            </Text>
            {runBy && (
              <Text
                as="p"
                textStyle="workspaceLabel"
                color="faint"
                noOfLines={1}
              >
                Run by {runBy}
              </Text>
            )}
          </HStack>
          <Text
            role="status"
            flexShrink={0}
            as="p"
            textStyle="workspaceLabel"
            color={
              running
                ? "workspace.info"
                : output?.timedOut
                  ? "workspace.warning"
                  : output
                    ? output.code === 0
                      ? "workspace.success"
                      : "workspace.error"
                    : "workspace.muted"
            }
          >
            {running
              ? "Running…"
              : output?.timedOut
                ? "Time limit"
                : output
                  ? output.code === 0
                    ? "Success"
                    : `Exit ${output.code}`
                  : "Idle"}
          </Text>
        </Flex>
        <Box
          flex="1"
          overflowY="auto"
          minH="0"
          px="md"
          py="sm"
          aria-live="polite"
        >
          {output || running ? (
            <Box
              className={output ? "run-result" : undefined}
              as="pre"
              textStyle="code"
              fontSize="14px"
              whiteSpace="pre-wrap"
              wordBreak="break-word"
              m="0"
            >
              {output?.stdout}
              {output?.stderr && (
                <Box as="span" color="workspace.error" display="block">
                  {output.stderr}
                </Box>
              )}
            </Box>
          ) : (
            <Text
              as="p"
              textStyle="code"
              fontSize="14px"
              color="workspace.muted"
            >
              Output appears here. Press Ctrl + Enter to run.
            </Text>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default CodingArea;
