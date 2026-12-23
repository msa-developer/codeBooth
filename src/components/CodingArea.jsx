"use client";
import { Button } from "@/components/ui/button";
import { useRef, useEffect, useState, useEffectEvent } from "react";
import dynamic from "next/dynamic";

const editorFont = "'JetBrainsMono Nerd Font Mono'";

const Editor = dynamic(
  async () => {
    const { Editor, loader } = await import("@monaco-editor/react");
    loader.config({ paths: { vs: "/monaco/vs" } });
    return Editor;
  },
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

function defineDarkTheme(monaco) {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const token = (name) =>
    styles
      .getPropertyValue("--" + name)
      .trim()
      .replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
  monaco.editor.defineTheme("codebooth-dark", {
    base: "vs-dark",
    inherit: true,
    rules: Object.entries({
      keyword: "keyword",
      string: "string",
      number: "number",
      comment: "muted-foreground",
      identifier: "foreground",
      delimiter: "secondary-foreground",
      type: "link",
    }).map(([tokenName, color]) => ({
      token: tokenName,
      foreground: token(color).slice(1),
    })),
    colors: {
      "editor.background": token("card"),
      "editor.foreground": token("foreground"),
      "editor.lineHighlightBackground": token("background"),
      "editorLineNumber.foreground": token("muted-foreground"),
      "editorLineNumber.activeForeground": token("foreground"),
      "editorCursor.foreground": token("link"),
      "editor.selectionBackground": token("selection"),
      "editor.inactiveSelectionBackground": token("selection"),
    },
  });
}

function PresenterTracking({ editor, monaco, canEdit, send, viewRef }) {
  const [following, follow] = useState(true);
  const latest = useRef();
  const publish = useEffectEvent((view) => send("view", view));

  useEffect(() => {
    if (canEdit) {
      let timer;
      // Wall-clock based so a reload/new session never reuses an older seq.
      let seq = Date.now() * 1000;
      function broadcast() {
        clearTimeout(timer);
        timer = undefined;
        const selection = editor.getSelection();
        const range = editor.getVisibleRanges()[0];
        if (!selection || !range) return;
        publish({
          seq: seq++,
          anchor: [selection.selectionStartLineNumber, selection.selectionStartColumn],
          cursor: [selection.positionLineNumber, selection.positionColumn],
          top: [range.startLineNumber, range.startColumn],
        });
      }
      function schedule() {
        timer ??= setTimeout(broadcast, 100);
      }
      schedule();
      const cursor = editor.onDidChangeCursorSelection(broadcast);
      const scroll = editor.onDidScrollChange(schedule);
      // New viewers need a sample even when the presenter is idle.
      const heartbeat = setInterval(schedule, 3000);
      return () => {
        clearTimeout(timer);
        clearInterval(heartbeat);
        cursor.dispose();
        scroll.dispose();
      };
    }

    const marks = editor.createDecorationsCollection();
    function display(view) {
      latest.current = view;
      const { anchor, cursor, top } = view;
      marks.set([
        {
          range: new monaco.Selection(...anchor, ...cursor),
          options: { className: "bg-link opacity-30" },
        },
        {
          range: new monaco.Range(...cursor, ...cursor),
          options: { beforeContentClassName: "border-l-2 border-link" },
        },
      ]);
      if (following) {
        const position = editor.getModel().validatePosition({ lineNumber: top[0], column: top[1] });
        editor.setScrollTop(Math.max(0, editor.getTopForPosition(position.lineNumber, position.column) - 14));
      }
    }
    viewRef.current = display;
    if (latest.current) display(latest.current);
    const content = editor.onDidChangeModelContent(() => {
      if (latest.current) display(latest.current);
    });
    const node = editor.getDomNode();
    const pause = () => follow(false);
    const pointer = event => {
      if (event.target.closest(".scrollbar")) pause();
    };
    const key = event => {
      if (["PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) pause();
    };
    node.addEventListener("wheel", pause, true);
    node.addEventListener("touchmove", pause, true);
    node.addEventListener("pointerdown", pointer, true);
    node.addEventListener("keydown", key, true);
    return () => {
      viewRef.current = null;
      content.dispose();
      marks.clear();
      node.removeEventListener("wheel", pause, true);
      node.removeEventListener("touchmove", pause, true);
      node.removeEventListener("pointerdown", pointer, true);
      node.removeEventListener("keydown", key, true);
    };
  }, [canEdit, editor, following, monaco, viewRef]);

  if (canEdit) return null;
  return (
    <Button
      variant="workspace"
      className="absolute right-4 bottom-2 z-5 h-7 shadow-sm"
      aria-pressed={following}
      title={following ? "Pause following" : "Follow presenter"}
      onClick={() => follow(!following)}
    >
      {following ? "Following presenter" : "Resume following"}
    </Button>
  );
}

export default function CodingArea({ state, edit, canEdit, run, online, send, viewRef }) {
  const [instance, setInstance] = useState();
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);
  const OnMount = (editor, monaco) => {
    setInstance({ editor, monaco });
    // Monaco may measure the fallback font before the web font loads.
    document.fonts.load(`1em ${editorFont}`).then(
      () => monaco.editor.remeasureFonts(),
      () => undefined,
    );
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
    <>
      {instance && online && (
        <PresenterTracking key={state.epoch} {...instance} {...{ canEdit, send, viewRef }} />
      )}
      <Editor
        height="100%"
        language={state.language}
        value={state.code}
        theme="codebooth-dark"
        beforeMount={defineDarkTheme}
        onMount={OnMount}
        onChange={(code) => {
          if (canEdit && code !== state.code) edit(code, state.language);
        }}
        options={{
          readOnly: !canEdit,
          minimap: { enabled: false },
          automaticLayout: true,
          fontSize: 15,
          lineHeight: 24,
          lineNumbersMinChars: 3,
          padding: { top: 14 },
          fontFamily: `${editorFont}, 'Geist Mono', monospace`,
          wordWrap: "on",
        }}
      />
    </>
  );
}
export { LANGUAGES };
