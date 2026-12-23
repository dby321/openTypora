package com.intellij.openapi.actionSystem;
import com.intellij.openapi.project.Project;
public class AnActionEvent {
  public Project getProject() { return null; }
  @SuppressWarnings("unchecked")
  public <T> T getData(DataKey<T> key) { return null; }
}
