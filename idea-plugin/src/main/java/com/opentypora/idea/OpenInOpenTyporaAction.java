package com.opentypora.idea;

import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.actionSystem.CommonDataKeys;
import com.intellij.openapi.vfs.VirtualFile;
import javax.swing.JOptionPane;

public class OpenInOpenTyporaAction extends AnAction {
    public OpenInOpenTyporaAction() {
        super("在 openTypora 中打开");
    }

    @Override
    public void actionPerformed(AnActionEvent event) {
        VirtualFile file = event.getData(CommonDataKeys.VIRTUAL_FILE);
        if (file == null || file.isDirectory()) {
            JOptionPane.showMessageDialog(null, "请先选择一个 Markdown 文件。", "openTypora", JOptionPane.INFORMATION_MESSAGE);
            return;
        }
        String executable = OpenTyporaConfig.resolveExecutable();
        if (executable == null) {
            JOptionPane.showMessageDialog(
                null,
                "未找到 openTypora 可执行文件。请运行菜单「openTypora → 设置 openTypora 路径…」，或设置 OPENTYPORA_PATH 环境变量。",
                "openTypora",
                JOptionPane.WARNING_MESSAGE
            );
            return;
        }
        try {
            new ProcessBuilder(executable, file.getPath()).start();
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(null, "启动 openTypora 失败：" + ex.getMessage(), "openTypora", JOptionPane.ERROR_MESSAGE);
        }
    }
}
