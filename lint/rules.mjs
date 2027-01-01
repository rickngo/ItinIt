const mostHooks = 12;
const fewHooks = {
  create(context) {
    const open = [];
    const enter = () => open.push(0);
    const leave = (node) => {
      const count = open.pop();
      if (count > mostHooks)
        context.report({
          node,
          message: `Calls ${count} hooks, and ${mostHooks} is the most. Split it by job.`,
        });
    };
    return {
      ":function": enter,
      ":function:exit": leave,
      "CallExpression[callee.name=/^use[A-Z]/]"() {
        if (open.length) open.push(open.pop() + 1);
      },
    };
  },
};

const outside = /^ Outside: \S/;
const instruction = /^\s*(eslint-(disable|enable)|@type \{|\*\s*@type \{|\/ <reference)/;
const noComments = {
  create({ report, sourceCode }) {
    return {
      Program() {
        for (const comment of sourceCode.getAllComments())
          if (!outside.test(comment.value) && !instruction.test(comment.value))
            report({
              loc: comment.loc,
              message:
                "Use a clear name, a type or a test, and fix what the comment excuses. Only a cause outside our code may stand here, as “// Outside: …”.",
            });
      },
    };
  },
};

const mostInputs = 16;
const namesIn = (pattern) =>
  pattern.type === "ObjectPattern"
    ? pattern.properties.flatMap((property) =>
        namesIn(property.type === "RestElement" ? property.argument : property.value),
      )
    : pattern.type === "AssignmentPattern"
      ? namesIn(pattern.left)
      : pattern.type === "Identifier"
        ? [pattern.name]
        : [];
const readName = ({ computed, property }) => (computed ? undefined : property.name);

const input = () => ({ read: new Set(), opened: false });

const fewInputs = {
  create(context) {
    const open = [];
    const enter = (node) => open.push(new Map(node.params.flatMap(namesIn).map((name) => [name, input()])));
    const leave = (node) => {
      const inputs = [...open.pop().values()];
      const count = inputs.reduce(
        (sum, { read, opened }) => sum + (opened || read.size > mostInputs ? read.size : 1),
        0,
      );
      if (count > mostInputs)
        context.report({
          node,
          message: `Uses ${count} inputs, counting what it takes out of each object, and ${mostInputs} is the most. Split it by job.`,
        });
    };
    const inputsWith = (name) => open.findLast((inputs) => inputs.has(name));
    return {
      ":function": enter,
      ":function:exit": leave,
      "VariableDeclarator[id.type='ObjectPattern'][init.type='Identifier']"({ id, init }) {
        const inputs = inputsWith(init.name);
        if (!inputs) return;
        inputs.get(init.name).opened = true;
        for (const name of namesIn(id)) inputs.set(name, input());
      },
      "MemberExpression[object.type='Identifier']"(node) {
        const name = readName(node);
        if (name) inputsWith(node.object.name)?.get(node.object.name).read.add(name);
      },
    };
  },
};

const sharedDates = {
  create: ({ report }) => ({
    "JSXOpeningElement[name.name='input'] > JSXAttribute[name.name='type'] Literal[value='date']"(node) {
      report({ node, message: "Use DateInput, which opens the calendar wherever it is pressed." });
    },
  }),
};

const rules = {
  rules: {
    "few-hooks": fewHooks,
    "no-comments": noComments,
    "few-inputs": fewInputs,
    "shared-dates": sharedDates,
  },
};
export default rules;
