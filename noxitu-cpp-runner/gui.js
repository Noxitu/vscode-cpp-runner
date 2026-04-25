
document.body.innerHTML = `
    <style>
    tbody td {
        padding: 2px 6px;
    }
    </style>
    <table><thead><tr><th>Duration</th><th>What</th></tr></thead><tbody></tbody></table>
`;


const vscode = acquireVsCodeApi();
const tbody = document.querySelector('tbody');
// const btn = document.getElementById('runCmd');

// // Send message to extension when clicked
// btn.onclick = () => {
//     resultArea.innerText = "Running command...";
//     vscode.postMessage({ command: 'executeAction' });
// };


// Listen for the result coming back from the extension
window.addEventListener('message', event => {
    const message = event.data;
    // if (message.command === 'showResult') {
    //     resultArea.innerText = message.data;
    // }
    if (message.command === 'time') {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${Math.round(message.data.duration)} ms</td><td>${message.data.what}</td>`;
        tbody.appendChild(tr);
    }
});
