const vscode = require('vscode');
const cp = require('child_process'); // To run shell commands


function getScriptUri(context, webview, path) {
    const scriptPath = vscode.Uri.joinPath(context.extensionUri, path);
    return webview.asWebviewUri(scriptPath);
}

let panel = null;
const outputChannel = vscode.window.createOutputChannel("Noxitu C++ Runner", {log: true});

function exec(command) {
    return new Promise((resolve, reject) => {
        const cwd = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const encoding = 'utf8';

        const startTime = process.hrtime.bigint();

        cp.exec(command, { cwd, encoding }, (err, stdout, stderr) => {
            const endTime = process.hrtime.bigint();
            const duration = Number(endTime - startTime) / 1e6;

            result = {stdout, stderr, duration};

            if (err) {
                reject(result);
                return;
            }

            return resolve(result);
        });
    });
}

function scheduleTask({ command, taskType, taskName, gcc }) {
    const task = new vscode.Task(
        { type: `noxitu-cpp-runner-${taskType}` },
        vscode.TaskScope.Workspace,
        taskName,
        'noxitu-cpp-runner',
        new vscode.ShellExecution(command),
        gcc ? "$gcc" : undefined
    );

    task.presentationOptions = {
        focus: false,
        panel: vscode.TaskPanelKind.Shared,
        reveal: vscode.TaskRevealKind.Never,
        clear: false
    };

    return new Promise(resolve => {
        vscode.tasks.executeTask(task).then(execution => {
            const handler = vscode.tasks.onDidEndTaskProcess(async e => {
                if (e.execution === execution) {
                    handler.dispose();
                    resolve(e);
                    return;
                }
            });
        })
    });
}

function openPanel(text) {
    if (panel === null) {
        panel = vscode.window.createWebviewPanel(
            'noxitu-cpp-runner-panel',            // Internal ID
            'C++',           // Title shown on the tab
            vscode.ViewColumn.Two,    // Where to show the tab (e.g., first editor group)
            {
                enableScripts: true,  // Allow JS in the webview
                retainContextWhenHidden: true // Keep webview alive when tab is switched
            }
        );

        panel.onDidDispose(() => {
            panel = null;
        });
    }
    else
    {
        panel.reveal(vscode.ViewColumn.Two, true);
    }

    panel.webview.html = `
        <!DOCTYPE html>
        <html lang="en">
        <body>
            <pre>${text}</pre>
        </body>
        </html>
    `;
}


function handleMessage(message, view) {
    if (message.command === 'executeAction') {
        // Example: Running a shell command like 'ls' or 'dir'
        cp.exec('echo Hello from Shell!', (err, stdout, stderr) => {
            const output = err ? stderr : stdout;

            // Send the result back to the webview
            view.webview.postMessage({ 
                command: 'showResult', 
                data: output.trim() 
            });

            openPanel(output.trim()); 
        });
    }
}

let view = null;

function activate(context) {
    const webviewProvider = {
        resolveWebviewView: (webviewView) => {
            view = webviewView;

            const scriptUri = getScriptUri(context, webviewView.webview, 'gui.js');

            webviewView.webview.options = { enableScripts: true };
            webviewView.webview.html = `<body></body><script src="${scriptUri}"></script>`;

            webviewView.webview.onDidReceiveMessage(message => {
                handleMessage(message, webviewView);
            });
        }
    };

    const badgeController = vscode.window.createTreeView('noxitu-cpp-runner-badge', {
        treeDataProvider: { 
            getTreeItem: (el) => el, 
            getChildren: () => [] 
        }
    });

    // Set the badge immediately on startup
    // badgeController.badge = { 
    //     value: 1, 
    //     tooltip: 'New Update Available' 
    // };

    context.subscriptions.push(badgeController);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('noxitu-cpp-runner-webview', webviewProvider)
    );

    vscode.workspace.onDidSaveTextDocument(async document => {
        const reportTime = (what, duration) => {
            if (view !== null)
                view.webview.postMessage({ 
                    command: 'time', 
                    data: {"what": what, "duration": duration}
                });
        };

        // Filter by scheme to avoid non-file resources (e.g., git previews)
        if (document.uri.scheme === "file" && document.languageId === "cpp") {
            outputChannel.appendLine(`Document saved: ${document.uri.fsPath}`);

            openPanel("[Compiling...]");

            const compilationCommand = `c++ "src/example.cpp" -o "build/example" -Wall -Wextra -Wpedantic -std=c++23 -fsanitize=address,undefined`;
            const compilationCommandTask = `c++ "src/example.cpp" -o "/dev/null" -Wall -Wextra -Wpedantic -std=c++23 -fsanitize=address,undefined`;
            const executionCommand = `"build/example"`;

            try
            {
                scheduleTask({ command: compilationCommandTask, taskType: "compilation", taskName: "Compile C++", gcc: true }).then(_ => {
                    outputChannel.appendLine(`Compilation [TASK] completed.`);
                });
                const {duration} = await exec(compilationCommand);
                reportTime("compile", duration);
            }
            catch (err) 
            {
                const {duration} = err;
                reportTime("compile", duration);
                openPanel("");
                return;
            }
            finally {
                outputChannel.appendLine(`Compilation finished.`);
            }

            openPanel("[Running...]");
            
            let stdout, stderr, duration;
            try
            {
                scheduleTask({ command: executionCommand, taskType: "execution", taskName: "Run C++", gcc: false }).then(_ => {
                    outputChannel.appendLine(`Execution [TASK] completed.`);
                });
                ({stdout, stderr, duration} = await exec(executionCommand));
            }
            catch (err)
            {
                ({stdout, stderr, duration} = err);
            }

            reportTime("run", duration);
            outputChannel.appendLine(`Execution finished.`);
            openPanel(stdout + "\n" + stderr);
        }
    });
}

exports.activate = activate;
