package com.opentypora.idea;

import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import javax.swing.JOptionPane;

public class SetOpenTyporaPathAction extends AnAction {
    public SetOpenTyporaPathAction() {
        super("设置 openTypora 路径…");
    }

    @Override
    public void actionPerformed(AnActionEvent event) {
        String current = OpenTyporaConfig.configuredPath();
        if (current == null) current = "";
        Object value = JOptionPane.showInputDialog(
            null,
            "请输入 openTypora 可执行文件路径（例如 Windows 的 openTypora.exe）：",
            "openTypora 路径设置",
            JOptionPane.QUESTION_MESSAGE,
            null,
            null,
            current
        );
        if (value == null) return;
        String path = String.valueOf(value).trim();
        OpenTyporaConfig.setConfiguredPath(path);
        JOptionPane.showMessageDialog(
            null,
            path.isEmpty() ? "已清除 openTypora 路径配置。" : "已保存 openTypora 路径：\n" + path,
            "openTypora",
            JOptionPane.INFORMATION_MESSAGE
        );
    }
}
